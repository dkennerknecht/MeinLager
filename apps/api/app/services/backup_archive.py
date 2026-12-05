import hashlib
import json
import os
import re
import tarfile
from pathlib import Path, PurePosixPath


SCHEMA_VERSION = 1
COMPONENTS = ("db.dump", "uploads.tar")
SHA256 = re.compile(r"[0-9a-f]{64}")


def hash_file(path: Path) -> str:
    with path.open("rb") as handle:
        return hashlib.file_digest(handle, "sha256").hexdigest()


def sync_directory(path: Path) -> None:
    fd = os.open(path, os.O_RDONLY | os.O_DIRECTORY)
    try:
        os.fsync(fd)
    finally:
        os.close(fd)


def validate_upload_member(member: tarfile.TarInfo) -> tarfile.TarInfo:
    path = PurePosixPath(member.name)
    if not path.parts or path.is_absolute() or ".." in path.parts or "\\" in member.name:
        raise ValueError(f"Invalid upload path: {member.name!r}")
    if not (member.isfile() or member.isdir()) or member.issparse():
        raise ValueError(f"Unsupported upload archive member: {member.name!r}")
    return member


def file_metadata(member: tarfile.TarInfo) -> tuple:
    return (
        member.type, member.size, member.mode, member.uid, member.gid,
        member.uname, member.gname, member.mtime, member.pax_headers,
    )


def is_identical_upload(archive: tarfile.TarFile, member: tarfile.TarInfo, extracted: Path) -> bool:
    with archive.extractfile(member) as duplicate, extracted.open("rb") as first:
        while chunk := duplicate.read(1024 * 1024):
            if first.read(len(chunk)) != chunk:
                return False
        return not first.read(1)


def stage_archive(snapshot: Path, workspace: Path, expected_sha: str | None = None) -> tuple[Path, Path]:
    """Unpack the v1 envelope and extract the verified uploads into a private directory."""
    with snapshot.open("rb") as source:
        if expected_sha:
            if hashlib.file_digest(source, "sha256").hexdigest() != expected_sha.lower():
                raise ValueError("Snapshot checksum mismatch.")
            source.seek(0)
        with tarfile.open(fileobj=source, mode="r:") as archive:
            members = {}
            for entry in archive:
                if entry.name not in (*COMPONENTS, "manifest.json") or entry.name in members:
                    raise ValueError(f"Unexpected or duplicate snapshot member: {entry.name!r}")
                if not entry.isfile() or entry.issparse():
                    raise ValueError(f"Unsupported snapshot archive member: {entry.name!r}")
                members[entry.name] = entry
            if members.keys() != {*COMPONENTS, "manifest.json"} or members["manifest.json"].size > 65536:
                raise ValueError("Snapshot must contain db.dump, uploads.tar and a valid manifest.json.")

            with archive.extractfile(members["manifest.json"]) as handle:
                manifest = json.load(handle)
            if not isinstance(manifest, dict) or manifest.get("schema_version") != SCHEMA_VERSION:
                raise ValueError("Snapshot schema version is not supported.")
            components = manifest.get("components")
            for name in COMPONENTS:
                metadata = components.get(name) if isinstance(components, dict) else None
                digest = metadata.get("sha256") if isinstance(metadata, dict) else None
                size = metadata.get("size_bytes") if isinstance(metadata, dict) else None
                if (
                    not isinstance(digest, str) or not SHA256.fullmatch(digest)
                    or type(size) is not int or size <= 0 or size != members[name].size
                ):
                    raise ValueError(f"Missing or invalid checksum/size for {name}.")
                checksum = hashlib.sha256()
                with archive.extractfile(members[name]) as handle, (workspace / name).open("xb") as target:
                    while chunk := handle.read(1024 * 1024):
                        checksum.update(chunk)
                        target.write(chunk)
                if checksum.hexdigest() != digest:
                    raise ValueError(f"Checksum mismatch for {name}.")

    incoming = workspace / "incoming-uploads"
    incoming.mkdir(mode=0o700)
    with tarfile.open(workspace / "uploads.tar", "r:") as archive:
        seen: dict[PurePosixPath, tarfile.TarInfo] = {}

        def filter_member(member: tarfile.TarInfo, destination: str) -> tarfile.TarInfo | None:
            validate_upload_member(member)
            name = PurePosixPath(member.name)
            previous = seen.get(name)
            if previous is not None:
                # Legacy tars may list a directory recursively more than once.
                if member.isdir() and previous.isdir():
                    return None
                if (
                    member.isfile() and previous.isfile() and file_metadata(member) == file_metadata(previous)
                    and is_identical_upload(archive, member, incoming / name)
                ):
                    return None
                raise ValueError("Conflicting duplicate upload archive member.")
            seen[name] = member
            return tarfile.data_filter(member, destination)

        archive.extractall(incoming, filter=filter_member)
    (workspace / "uploads.tar").unlink()
    return workspace / "db.dump", incoming
