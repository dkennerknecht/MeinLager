#!/usr/bin/env python3
"""Verify or restore a MeinLager snapshot while the Compose API and web are stopped."""

import argparse
import json
import os
import re
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"


def docker_output(*args: str) -> str:
    return subprocess.check_output(["docker", *args], cwd=ROOT, text=True)


def check_offline_layout(*, recovering: bool) -> None:
    config = json.loads(docker_output("compose", "config", "--format", "json"))
    services = config["services"]
    expected_mounts = {
        "api": (("uploads", "/data/uploads"), ("backups", "/data/backups")),
        "postgres": (("postgres", "/var/lib/postgresql/data"),),
    }
    if DATA.resolve() != DATA or not DATA.is_dir():
        raise ValueError("Restore requires a real ./data directory at the default path.")
    for service, entries in expected_mounts.items():
        volumes = services[service].get("volumes", [])
        for directory, target in entries:
            path = DATA / directory
            missing_during_cutover = (
                recovering and directory == "uploads" and not path.exists()
                and (DATA / ".restore-pending" / "plan.json").is_file()
            )
            if (
                path.is_symlink() or (not missing_during_cutover and not path.is_dir())
                or not any(
                    volume["type"] == "bind" and Path(volume["source"]) == path and volume["target"] == target
                    for volume in volumes
                )
            ):
                raise ValueError(f"Restore requires the default Compose bind mount for {service}: {path} -> {target}.")

    active_ids = docker_output("ps", "--quiet").split()
    containers = json.loads(docker_output("inspect", *active_ids)) if active_ids else []
    postgres_ids = set(docker_output("compose", "ps", "--quiet", "postgres").split())
    postgres_reached = False
    upload_path = DATA / "uploads"
    backup_path = DATA / "backups"
    for container in containers:
        labels = container["Config"].get("Labels") or {}
        role = labels.get("com.docker.compose.service")
        if labels.get("com.docker.compose.project") == config["name"] and role in {"api", "web"}:
            raise RuntimeError("Stop api and web (including any Compose one-off workers) before restore.")
        for mount in container.get("Mounts", []):
            if mount["Type"] != "bind":
                continue
            source = Path(mount["Source"])
            if any(path.is_relative_to(source) or source.is_relative_to(path) for path in (upload_path, backup_path)):
                raise RuntimeError("A running container still has access to the uploads or backup directories.")
            if (
                container["Id"] in postgres_ids and source == DATA / "postgres"
                and mount["Destination"] == "/var/lib/postgresql/data"
                and container["State"]["Status"] == "running"
            ):
                postgres_reached = True
    if not postgres_reached:
        raise RuntimeError("Start only the project's postgres service before restore.")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--verify-only", action="store_true", help="Stage and verify, without replacing anything.")
    mode.add_argument("--confirm", action="store_true", help="Replace the app database and uploads.")
    mode.add_argument("--recover", action="store_true", help="Resolve a pending interrupted restore.")
    parser.add_argument("snapshot", nargs="?", type=Path, help="Path to a trusted snapshot tar.")
    parser.add_argument("--sha256", help="Expected SHA-256 of the entire snapshot (e.g. from the admin UI).")
    args = parser.parse_args()
    if args.recover == (args.snapshot is not None):
        parser.error("Provide a snapshot for --verify-only/--confirm, and omit it for --recover.")
    if args.sha256 is not None and (args.recover or not re.fullmatch(r"[a-fA-F0-9]{64}", args.sha256)):
        parser.error("--sha256 requires a 64-digit hex checksum and a snapshot.")
    try:
        if args.snapshot:
            snapshot = args.snapshot.resolve(strict=True)
            if not snapshot.is_file() or ":" in str(snapshot):
                raise ValueError("Snapshot must be a regular file; its path must not contain a colon.")
        endpoint = os.environ.get("DOCKER_HOST") or docker_output(
            "context", "inspect", "--format", "{{.Endpoints.docker.Host}}",
        ).strip()
        if not endpoint.startswith("unix://"):
            raise RuntimeError("Restore must be run on the Docker host with a local Unix socket.")
        check_offline_layout(recovering=args.recover)
        command = ["docker", "compose", "run", "--rm", "--no-deps", "-T",
                   "-v", f"{DATA}:/maintenance",
                   # Override the API's child bind to prevent Docker from creating a missing uploads dir
                   # if an interrupted cutover stopped between the two directory renames.
                   "-v", f"{DATA}:/data/uploads:ro"]
        if args.snapshot:
            command.extend(["-v", f"{snapshot}:/snapshot.tar:ro"])
        command.extend(["--entrypoint", "python", "api", "-m", "app.scripts.restore_backup"])
        command.append("--recover" if args.recover else "--verify-only" if args.verify_only else "--confirm")
        if args.sha256:
            command.extend(["--sha256", args.sha256])
        return subprocess.call(command, cwd=ROOT, stdin=subprocess.DEVNULL)
    except (OSError, ValueError, RuntimeError, subprocess.CalledProcessError) as error:
        print(f"Restore refused: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
