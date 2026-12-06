"""Container-side offline restore. Invoke through infra/scripts/restore_backup.py."""

import argparse
import fcntl
import json
import os
import re
import shutil
import signal
import stat
import subprocess
import sys
from dataclasses import asdict, dataclass
from pathlib import Path, PurePosixPath
from typing import Callable
from uuid import uuid4

import psycopg
from alembic.config import Config
from alembic.script import ScriptDirectory
from psycopg import sql
from sqlalchemy.engine import make_url

from app.core.config import settings
from app.services.backup_archive import SHA256, stage_archive, sync_directory


TIMEOUT_PREAMBLE = (
    b"\nSET statement_timeout = 0;\nSET lock_timeout = 0;\nSET idle_in_transaction_session_timeout = 0;\n"
)
PG17_TIMEOUT = b"SET transaction_timeout = 0;\n"


def compatible_preamble(header: bytes, server_version: int) -> bytes:
    if server_version >= 170000:
        return header
    start = header.find(b"\nSET statement_timeout = 0;\n")
    if start >= 0 and header.startswith(TIMEOUT_PREAMBLE + PG17_TIMEOUT + b"SET client_encoding = ", start):
        offset = start + len(TIMEOUT_PREAMBLE)
        return header[:offset] + header[offset + len(PG17_TIMEOUT):]
    return header


@dataclass(frozen=True)
class RestorePlan:
    token: str
    target: str
    original_oid: int

    @property
    def stage(self) -> str:
        return f"meinlager_stage_{self.token}"

    @property
    def previous(self) -> str:
        return f"meinlager_previous_{self.token}"


class PostgresRestore:
    _cutover_lock_id = 1920281597

    def __init__(self, database_url: str):
        url = make_url(database_url)
        if (
            url.get_backend_name() != "postgresql" or url.host != "postgres"
            or url.port not in (None, 5432) or url.query or not url.username
            or not url.database or not re.fullmatch(r"[a-zA-Z0-9_]{1,63}", url.database)
            or url.database in {"postgres", "template0", "template1"}
        ):
            raise ValueError("Restore requires the local Compose postgres service and a dedicated app database.")
        self.target = url.database
        self.connection = url.translate_connect_args(username="user", database="dbname")
        self.connection["port"] = 5432

    def connect(self, database: str, *, autocommit: bool = False):
        return psycopg.connect(
            **(self.connection | {"dbname": database}), autocommit=autocommit, connect_timeout=10,
            options="-c lock_timeout=10000",
        )

    def database_oids(self, *names: str) -> dict[str, int]:
        with self.connect("postgres") as connection:
            self._lock_cutover(connection)
            return dict(connection.execute("SELECT datname, oid FROM pg_database WHERE datname = ANY(%s)", (list(names),)))

    def _lock_cutover(self, connection) -> None:
        # A recovery lookup must wait for an in-flight COMMIT, even after losing its connection.
        connection.execute("SELECT pg_advisory_xact_lock(%s)", (self._cutover_lock_id,))

    def stage_database(self, plan: RestorePlan, dump: Path, uploads: Path) -> str:
        with self.connect("postgres", autocommit=True) as connection:
            connection.execute(sql.SQL("CREATE DATABASE {} TEMPLATE template0").format(sql.Identifier(plan.stage)))
            server_version = connection.info.server_version
        self.load_dump(plan.stage, dump, server_version)
        with self.connect(plan.stage) as connection:
            revisions = connection.execute("SELECT version_num FROM public.alembic_version").fetchall()
            scripts = ScriptDirectory.from_config(Config("/app/alembic.ini"))
            if len(revisions) != 1 or scripts.get_revision(revisions[0][0]) is None:
                raise ValueError("Staged database has an unknown MeinLager schema version.")

            queries = [
                "SELECT relative_path FROM public.item_images",
                "SELECT avatar_relative_path FROM public.users WHERE avatar_relative_path IS NOT NULL",
            ]
            if connection.execute("SELECT to_regclass('public.ai_training_samples')").fetchone()[0]:
                queries.append("SELECT image_path FROM public.ai_training_samples")
            if connection.execute("SELECT to_regclass('public.capture_drafts')").fetchone()[0]:
                queries.append("SELECT photo_path FROM public.capture_drafts WHERE photo_path IS NOT NULL")
                connection.execute(
                    "UPDATE public.capture_drafts SET suggestion_status = 'queued', "
                    "suggestion_claim = NULL, suggestion_started_at = NULL WHERE suggestion_status = 'processing'"
                )
            if connection.execute("SELECT to_regclass('public.capture_detail_photos')").fetchone()[0]:
                queries.append("SELECT relative_path FROM public.capture_detail_photos")
            if connection.execute("SELECT to_regclass('public.item_image_edits')").fetchone()[0]:
                queries.append("SELECT relative_path FROM public.item_image_edits WHERE relative_path IS NOT NULL")
                if connection.execute(
                    "SELECT 1 FROM information_schema.columns WHERE table_schema = 'public' "
                    "AND table_name = 'item_image_edits' AND column_name = 'uncropped_path'"
                ).fetchone():
                    queries.append("SELECT uncropped_path FROM public.item_image_edits WHERE uncropped_path IS NOT NULL")
                connection.execute(
                    "UPDATE public.item_image_edits SET status = 'failed', error_code = 'interrupted', "
                    "started_at = NULL WHERE status IN ('queued', 'processing')"
                )
            for query in queries:
                with connection.cursor(name="restore_upload_check") as cursor:
                    cursor.execute(query)
                    for (reference,) in cursor:
                        path = PurePosixPath(reference)
                        if path.is_absolute() or ".." in path.parts or not (uploads / path).is_file():
                            raise ValueError(f"Staged upload missing or invalid: {reference!r}")

            connection.execute(
                "UPDATE public.backup_operation_locks SET is_locked = false, operation = NULL, "
                "operation_id = NULL, locked_at = NULL"
            )
            if connection.execute("SELECT to_regclass('public.auth_sessions')").fetchone()[0]:
                connection.execute("DELETE FROM public.auth_sessions")
            for table in ("backup_snapshots", "restore_runs"):
                connection.execute(sql.SQL(
                    "UPDATE public.{} SET status = 'FAILED', completed_at = now(), "
                    "error_message = 'Interrupted by snapshot restore.' WHERE status IN ('PENDING', 'RUNNING')"
                ).format(sql.Identifier(table)))
            return revisions[0][0]

    def load_dump(self, database: str, dump: Path, server_version: int) -> None:
        # The PG17 client reads v1.16 custom archives but emits a setting PG16 does not know.
        # Translate just that fixed header; every actual SQL error must still abort the load.
        env = {key: value for key, value in os.environ.items() if not key.startswith("PG")}
        env.update(PGPASSWORD=self.connection.get("password", ""), PGCONNECT_TIMEOUT="10")
        with subprocess.Popen(
            ["pg_restore", "--exit-on-error", "--no-owner", "--no-privileges", "--file=-", str(dump)],
            stdout=subprocess.PIPE,
        ) as render:
            try:
                with subprocess.Popen(
                    ["psql", "-X", "-v", "ON_ERROR_STOP=1", "--single-transaction", "--no-password",
                     "-h", "postgres", "-p", "5432", "-U", self.connection["user"], "-d", database, "--file=-"],
                    env=env, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL,
                ) as load:
                    try:
                        load.stdin.write(compatible_preamble(render.stdout.read(8192), server_version))
                        shutil.copyfileobj(render.stdout, load.stdin)
                        if render.wait() != 0:
                            raise RuntimeError("pg_restore could not render the database dump.")
                        load.stdin.close()
                        if load.wait() != 0:
                            raise RuntimeError("psql failed to load the staged database.")
                    except BaseException:
                        if load.poll() is None:
                            load.terminate()
                        raise
            except BaseException:
                if render.poll() is None:
                    render.terminate()
                raise

    def swap_databases(self, plan: RestorePlan, switch_uploads: Callable[[], None]) -> None:
        with self.connect("postgres") as connection:
            self._lock_cutover(connection)
            connection.execute("SET LOCAL synchronous_commit = on")
            current = connection.execute("SELECT oid FROM pg_database WHERE datname = %s", (plan.target,)).fetchone()
            if current != (plan.original_oid,):
                raise RuntimeError("The live database changed while restore was being staged.")
            # Both names change in one PostgreSQL transaction. RENAME refuses active connections.
            connection.execute(sql.SQL("ALTER DATABASE {} RENAME TO {}").format(
                sql.Identifier(plan.target), sql.Identifier(plan.previous),
            ))
            connection.execute(sql.SQL("ALTER DATABASE {} RENAME TO {}").format(
                sql.Identifier(plan.stage), sql.Identifier(plan.target),
            ))
            connection.execute(sql.SQL("ALTER DATABASE {} ALLOW_CONNECTIONS false").format(
                sql.Identifier(plan.previous),
            ))
            switch_uploads()

    def drop_stage(self, plan: RestorePlan) -> None:
        with self.connect("postgres", autocommit=True) as connection:
            connection.execute(sql.SQL("DROP DATABASE IF EXISTS {}").format(sql.Identifier(plan.stage)))


def rename_and_sync(source: Path, destination: Path) -> None:
    source.rename(destination)
    sync_directory(source.parent)
    if source.parent != destination.parent:
        sync_directory(destination.parent)


class OfflineRestore:
    def __init__(self, root: Path, postgres: PostgresRestore):
        self.root = root
        self.postgres = postgres
        self.uploads = root / "uploads"
        self.pending = root / ".restore-pending"
        self.journal = self.pending / "plan.json"
        self.previous = self.pending / "previous-uploads"
        self.incoming = self.pending / "incoming-uploads"

    def restore(self, snapshot: Path, expected_sha: str | None, *, verify_only: bool) -> str:
        if self.pending.exists():
            raise RuntimeError("An interrupted restore exists. Run --recover while the application is stopped.")
        if self.uploads.is_symlink() or not self.uploads.is_dir() or self.uploads.stat().st_dev != self.root.stat().st_dev:
            raise RuntimeError("The uploads directory must be a real directory on the data filesystem.")
        target = self.postgres.target
        original_oid = self.postgres.database_oids(target).get(target)
        if original_oid is None:
            raise RuntimeError("Target database is missing; provision the empty Compose database first.")
        plan = RestorePlan(uuid4().hex[:16], target, original_oid)
        if self.postgres.database_oids(plan.stage, plan.previous):
            raise RuntimeError("Temporary database name already exists.")
        self.pending.mkdir(mode=0o700)
        sync_directory(self.root)
        try:
            plan_file = self.pending / "plan.tmp"
            with plan_file.open("x", encoding="utf-8") as handle:
                json.dump(asdict(plan), handle)
                handle.flush()
                os.fsync(handle.fileno())
            rename_and_sync(plan_file, self.journal)

            dump, incoming = stage_archive(snapshot, self.pending, expected_sha)
            revision = self.postgres.stage_database(plan, dump, incoming)
            print(f"Verified staged database (Alembic revision {revision}) and uploads.", flush=True)
            dump.unlink()
            if not verify_only:
                self.prepare_uploads()
                self.postgres.swap_databases(plan, self.switch_uploads)
        except BaseException as error:
            # A lost connection during COMMIT is ambiguous; recover from the actual DB names/OIDs.
            try:
                outcome = self.recover()
            except BaseException as recovery_error:
                raise RuntimeError(
                    f"Restore interrupted ({error}); recovery failed ({recovery_error}). "
                    "Keep the application stopped and run --recover."
                ) from recovery_error
            if outcome.startswith("Restore committed."):
                return outcome
            raise
        return self.recover()

    def switch_uploads(self) -> None:
        rename_and_sync(self.uploads, self.previous)
        rename_and_sync(self.incoming, self.uploads)

    def prepare_uploads(self) -> None:
        current = self.uploads.stat()
        incoming = self.incoming.stat()
        if (incoming.st_uid, incoming.st_gid) != (current.st_uid, current.st_gid):
            os.chown(self.incoming, current.st_uid, current.st_gid)
        self.incoming.chmod(stat.S_IMODE(current.st_mode))
        for directory, _, files in os.walk(self.incoming, topdown=False):
            for name in files:
                with (Path(directory) / name).open("rb") as handle:
                    os.fsync(handle.fileno())
            sync_directory(Path(directory))

    def recover(self) -> str:
        if not self.pending.exists():
            return "No pending restore."
        if not self.journal.exists():
            if self.previous.exists() or not self.uploads.is_dir():
                raise RuntimeError("Pending restore journal is missing; manual recovery is required.")
            # No mutation is possible before the durable journal has been written.
            shutil.rmtree(self.pending)
            sync_directory(self.root)
            return "Incomplete preparation removed; live data unchanged."
        plan = RestorePlan(**json.loads(self.journal.read_text(encoding="utf-8")))
        if plan.target != self.postgres.target or not re.fullmatch(r"[0-9a-f]{16}", plan.token):
            raise RuntimeError("Pending restore does not match the configured database.")
        ids = self.postgres.database_oids(plan.target, plan.stage, plan.previous)
        if ids.get(plan.target) == plan.original_oid and plan.previous not in ids:
            if self.previous.exists():
                if self.uploads.exists():
                    if self.incoming.exists():
                        raise RuntimeError("Unexpected uploads directories; manual recovery is required.")
                    rename_and_sync(self.uploads, self.incoming)
                rename_and_sync(self.previous, self.uploads)
            if not self.uploads.is_dir():
                raise RuntimeError("Live uploads directory is missing.")
            if plan.stage in ids:
                self.postgres.drop_stage(plan)
            shutil.rmtree(self.pending)
            sync_directory(self.root)
            return "Live database and uploads unchanged; staging removed."
        if (
            ids.get(plan.previous) == plan.original_oid and plan.target in ids and plan.stage not in ids
            and self.previous.is_dir() and self.uploads.is_dir() and not self.incoming.exists()
        ):
            kept = self.root / f".restore-kept-{plan.token}"
            rename_and_sync(self.pending, kept)
            return f"Restore committed. Previous database: {plan.previous}; previous uploads: {kept.name}/previous-uploads."
        raise RuntimeError("Unexpected database or upload state; keep the application stopped for manual recovery.")


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group(required=True)
    mode.add_argument("--verify-only", action="store_true")
    mode.add_argument("--confirm", action="store_true")
    mode.add_argument("--recover", action="store_true")
    parser.add_argument("--sha256")
    args = parser.parse_args()
    if args.sha256 is not None and (args.recover or not SHA256.fullmatch(args.sha256.lower())):
        parser.error("--sha256 requires a 64-digit hex checksum and a snapshot.")
    root = Path("/maintenance")
    if not os.path.ismount(root):
        parser.error("Use the host maintenance wrapper with its dedicated /maintenance bind mount.")

    def terminate(_signal, _frame):
        raise KeyboardInterrupt("Maintenance command interrupted.")

    signal.signal(signal.SIGTERM, terminate)
    try:
        with (root / ".restore.lock").open("a") as lock:
            fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
            restore = OfflineRestore(root, PostgresRestore(settings.database_url))
            if args.recover:
                print(restore.recover())
            else:
                print(restore.restore(Path("/snapshot.tar"), args.sha256, verify_only=args.verify_only))
        return 0
    except (Exception, KeyboardInterrupt) as error:
        print(f"Restore maintenance failed: {error}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
