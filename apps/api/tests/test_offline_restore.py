import hashlib
import json
import tarfile
from io import BytesIO

import pytest

from app.scripts.restore_backup import OfflineRestore, PG17_TIMEOUT, TIMEOUT_PREAMBLE, RestorePlan, compatible_preamble
from app.services.backup_archive import stage_archive


def add_file(tar, name, data):
    member = tarfile.TarInfo(name)
    member.size = len(data)
    tar.addfile(member, BytesIO(data))


def test_pg17_compatibility_removes_only_the_fixed_header_for_pg16():
    prologue = b"-- Dumper header\n" + TIMEOUT_PREAMBLE
    body = b"SET client_encoding = 'UTF8';\nCOPY data FROM stdin;\n" + PG17_TIMEOUT + TIMEOUT_PREAMBLE
    script = prologue + PG17_TIMEOUT + body
    assert compatible_preamble(script, 160000) == prologue + body
    assert compatible_preamble(script, 170000) == script
    assert compatible_preamble(prologue + body, 160000) == prologue + body


def snapshot_archive(tmp_path, *, member_name="images/photo.txt", link_type=None, bad_manifest=None, append=None):
    packed_uploads = BytesIO()
    with tarfile.open(fileobj=packed_uploads, mode="w") as uploads:
        if link_type:
            member = tarfile.TarInfo(member_name)
            member.type = link_type
            member.linkname = "../../outside"
            uploads.addfile(member)
        else:
            add_file(uploads, member_name, b"restored upload")
        if append:
            append(uploads)
    components = {"db.dump": b"test dump", "uploads.tar": packed_uploads.getvalue()}
    manifest = {"schema_version": 1, "components": {
        name: {"sha256": hashlib.sha256(data).hexdigest(), "size_bytes": len(data)}
        for name, data in components.items()
    }}
    if bad_manifest:
        bad_manifest(manifest)
    snapshot = tmp_path / "input.tar"
    with tarfile.open(snapshot, "w") as archive:
        for name, data in components.items():
            add_file(archive, name, data)
        add_file(archive, "manifest.json", json.dumps(manifest).encode())
    return snapshot


class FakePostgres:
    target = "meinlager"

    def __init__(self, fail_at=None):
        self.fail_at = fail_at
        self.databases = {self.target: 100}

    def database_oids(self, *names):
        return {name: self.databases[name] for name in names if name in self.databases}

    def stage_database(self, plan, dump, uploads):
        assert dump.read_bytes() == b"test dump"
        assert (uploads / "images/photo.txt").read_bytes() == b"restored upload"
        self.databases[plan.stage] = 200
        if self.fail_at == "stage":
            raise RuntimeError("database validation error")
        return "0014_session_security"

    def swap_databases(self, plan, switch_uploads):
        switch_uploads()
        if self.fail_at == "swap":
            raise RuntimeError("database rename error")
        self.databases[plan.previous] = self.databases.pop(plan.target)
        self.databases[plan.target] = self.databases.pop(plan.stage)
        if self.fail_at == "commit-ack":
            raise RuntimeError("database response lost after commit")

    def drop_stage(self, plan):
        self.databases.pop(plan.stage)


@pytest.mark.parametrize("fail_at", ["stage", "swap"])
def test_restore_failure_preserves_database_and_uploads(tmp_path, fail_at):
    postgres = FakePostgres(fail_at)
    restore = OfflineRestore(tmp_path, postgres)
    restore.uploads.mkdir(exist_ok=True)
    (restore.uploads / "original.txt").write_text("current upload")
    snapshot = snapshot_archive(tmp_path)
    with pytest.raises(RuntimeError, match="database .* error"):
        restore.restore(snapshot, None, verify_only=False)
    assert postgres.databases == {postgres.target: 100}
    assert list(restore.uploads.iterdir()) == [restore.uploads / "original.txt"]
    assert not restore.pending.exists()


def test_restore_rolls_back_first_rename_when_second_rename_fails(tmp_path, monkeypatch):
    from app.scripts import restore_backup

    postgres = FakePostgres()
    restore = OfflineRestore(tmp_path, postgres)
    restore.uploads.mkdir(exist_ok=True)
    (restore.uploads / "original.txt").write_text("current upload")
    snapshot = snapshot_archive(tmp_path)
    rename = restore_backup.rename_and_sync

    def failing_rename(source, destination):
        if source == restore.incoming:
            raise OSError("second rename failed")
        rename(source, destination)

    monkeypatch.setattr(restore_backup, "rename_and_sync", failing_rename)
    with pytest.raises(OSError, match="second rename failed"):
        restore.restore(snapshot, None, verify_only=False)
    assert postgres.databases == {postgres.target: 100}
    assert (restore.uploads / "original.txt").read_text() == "current upload"
    assert not restore.pending.exists()


def test_recover_after_process_death_between_upload_renames(tmp_path):
    postgres = FakePostgres()
    restore = OfflineRestore(tmp_path, postgres)
    restore.uploads.mkdir(exist_ok=True)
    (restore.uploads / "original.txt").write_text("current upload")
    restore.pending.mkdir()
    plan = RestorePlan("0123456789abcdef", postgres.target, 100)
    postgres.databases[plan.stage] = 200
    restore.journal.write_text(json.dumps({"token": plan.token, "target": plan.target, "original_oid": 100}))
    restore.incoming.mkdir()
    restore.uploads.rename(restore.previous)

    assert not restore.uploads.exists()
    assert restore.recover().startswith("Live database and uploads unchanged")
    assert (restore.uploads / "original.txt").read_text() == "current upload"
    assert postgres.databases == {postgres.target: 100}
    assert not restore.pending.exists()


@pytest.mark.parametrize("verify_only, fail_at", [(True, None), (False, None), (False, "commit-ack")])
def test_restore_cutover_keeps_previous_data_and_does_not_touch_ml(tmp_path, verify_only, fail_at):
    postgres = FakePostgres(fail_at)
    restore = OfflineRestore(tmp_path, postgres)
    restore.uploads.mkdir(exist_ok=True)
    (restore.uploads / "original.txt").write_text("current upload")
    ml = tmp_path / "ml"
    ml.mkdir()
    (ml / "model.pkl").write_bytes(b"live ML state")
    restore.restore(snapshot_archive(tmp_path), None, verify_only=verify_only)
    assert not restore.pending.exists()
    assert (ml / "model.pkl").read_bytes() == b"live ML state"
    if verify_only:
        assert postgres.databases == {postgres.target: 100}
        assert (restore.uploads / "original.txt").exists()
    else:
        assert postgres.databases[postgres.target] == 200
        assert sorted(postgres.databases.values()) == [100, 200]
        assert (restore.uploads / "images/photo.txt").exists()
        assert len(list(tmp_path.glob(".restore-kept-*/previous-uploads/original.txt"))) == 1


@pytest.mark.parametrize("name, link_type", [
    ("../outside", None), ("/outside", None), ("symlink", tarfile.SYMTYPE),
    ("hardlink", tarfile.LNKTYPE), ("fifo", tarfile.FIFOTYPE),
])
def test_restore_rejects_unsafe_upload_members(tmp_path, name, link_type):
    snapshot = snapshot_archive(tmp_path, member_name=name, link_type=link_type)
    with pytest.raises(ValueError, match="Invalid upload path|Unsupported upload archive member"):
        stage_archive(snapshot, tmp_path)


def add_directory(archive, name):
    directory = tarfile.TarInfo(name)
    directory.type = tarfile.DIRTYPE
    archive.addfile(directory)


def test_identical_legacy_upload_entries_are_deduplicated(tmp_path):
    def duplicates(archive):
        add_directory(archive, "images")
        add_directory(archive, "images/")
        add_file(archive, "images/photo.txt", b"restored upload")

    snapshot = snapshot_archive(tmp_path, append=duplicates)
    _, incoming = stage_archive(snapshot, tmp_path)
    assert (incoming / "images/photo.txt").read_bytes() == b"restored upload"


@pytest.mark.parametrize("collision", ["different bytes", "different metadata", "directory"])
def test_restore_rejects_conflicting_duplicate_legacy_members(tmp_path, collision):
    def duplicate(archive):
        name = "images/photo.txt"
        if collision == "directory":
            add_directory(archive, name)
        else:
            member = tarfile.TarInfo(name)
            member.mode = 0o600 if collision == "different metadata" else 0o644
            data = b"restored upload" if collision == "different metadata" else b"altered payload"
            member.size = len(data)
            archive.addfile(member, BytesIO(data))

    snapshot = snapshot_archive(tmp_path, append=duplicate)
    with pytest.raises(ValueError, match="Conflicting duplicate"):
        stage_archive(snapshot, tmp_path)


@pytest.mark.parametrize("key, value, message", [
    ("sha256", None, "invalid checksum/size"),
    ("sha256", "0" * 64, "Checksum mismatch"),
    ("size_bytes", 1, "invalid checksum/size"),
])
def test_restore_requires_valid_manifest_checksums_and_sizes(tmp_path, key, value, message):
    def tamper(manifest):
        manifest["components"]["db.dump"][key] = value

    snapshot = snapshot_archive(tmp_path, bad_manifest=tamper)
    with pytest.raises(ValueError, match=message):
        stage_archive(snapshot, tmp_path)
