"""add backup and restore tables

Revision ID: 0011_backup_restore
Revises: 0010_role_name_migration
Create Date: 2026-04-09 00:00:00
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0011_backup_restore"
down_revision = "0010_role_name_migration"
branch_labels = None
depends_on = None


backup_snapshot_kind = postgresql.ENUM("MANUAL", "SCHEDULED", "PRE_RESTORE", name="backup_snapshot_kind")
backup_snapshot_status = postgresql.ENUM("PENDING", "RUNNING", "SUCCESS", "FAILED", name="backup_snapshot_status")
restore_run_status = postgresql.ENUM("PENDING", "RUNNING", "SUCCESS", "FAILED", name="restore_run_status")

backup_snapshot_kind_column = postgresql.ENUM("MANUAL", "SCHEDULED", "PRE_RESTORE", name="backup_snapshot_kind", create_type=False)
backup_snapshot_status_column = postgresql.ENUM("PENDING", "RUNNING", "SUCCESS", "FAILED", name="backup_snapshot_status", create_type=False)
restore_run_status_column = postgresql.ENUM("PENDING", "RUNNING", "SUCCESS", "FAILED", name="restore_run_status", create_type=False)


def upgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"
    backup_snapshot_kind.create(bind, checkfirst=True)
    backup_snapshot_status.create(bind, checkfirst=True)
    restore_run_status.create(bind, checkfirst=True)

    op.create_table(
        "backup_snapshots",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("kind", backup_snapshot_kind_column, nullable=False),
        sa.Column("status", backup_snapshot_status_column, nullable=False, server_default="PENDING"),
        sa.Column("file_path", sa.String(length=1024), nullable=True),
        sa.Column("file_size_bytes", sa.BigInteger(), nullable=True),
        sa.Column("sha256", sa.String(length=64), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("source_snapshot_id", sa.String(length=36), nullable=True),
        sa.Column("summary_json", sa.JSON(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"]),
        sa.ForeignKeyConstraint(["source_snapshot_id"], ["backup_snapshots.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_backup_snapshots_kind"), "backup_snapshots", ["kind"], unique=False)
    op.create_index(op.f("ix_backup_snapshots_status"), "backup_snapshots", ["status"], unique=False)

    op.create_table(
        "restore_runs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("target_snapshot_id", sa.String(length=36), nullable=False),
        sa.Column("pre_restore_snapshot_id", sa.String(length=36), nullable=True),
        sa.Column("status", restore_run_status_column, nullable=False, server_default="PENDING"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("triggered_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["target_snapshot_id"], ["backup_snapshots.id"]),
        sa.ForeignKeyConstraint(["pre_restore_snapshot_id"], ["backup_snapshots.id"]),
        sa.ForeignKeyConstraint(["triggered_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_restore_runs_status"), "restore_runs", ["status"], unique=False)

    op.create_table(
        "backup_operation_locks",
        sa.Column("id", sa.Integer(), nullable=False),
        sa.Column("is_locked", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("operation", sa.String(length=64), nullable=True),
        sa.Column("operation_id", sa.String(length=36), nullable=True),
        sa.Column("locked_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.PrimaryKeyConstraint("id"),
    )

    op.execute(
        sa.text(
            """
            INSERT INTO backup_operation_locks (id, is_locked, operation, operation_id, locked_at)
            VALUES (1, :is_locked, NULL, NULL, NULL)
            """
        ).bindparams(is_locked=False)
    )

    if not is_postgres:
        # sqlite keeps enum information as constraints, explicit type lifecycle is no-op.
        return


def downgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"

    op.drop_table("backup_operation_locks")
    op.drop_index(op.f("ix_restore_runs_status"), table_name="restore_runs")
    op.drop_table("restore_runs")
    op.drop_index(op.f("ix_backup_snapshots_status"), table_name="backup_snapshots")
    op.drop_index(op.f("ix_backup_snapshots_kind"), table_name="backup_snapshots")
    op.drop_table("backup_snapshots")

    if is_postgres:
        restore_run_status.drop(bind, checkfirst=True)
        backup_snapshot_status.drop(bind, checkfirst=True)
        backup_snapshot_kind.drop(bind, checkfirst=True)
