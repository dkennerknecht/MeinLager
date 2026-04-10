"""add ai training samples and runs

Revision ID: 0012_ai_training
Revises: 0011_backup_restore
Create Date: 2026-04-10 00:00:00
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0012_ai_training"
down_revision = "0011_backup_restore"
branch_labels = None
depends_on = None


ai_training_run_status = postgresql.ENUM("PENDING", "RUNNING", "SUCCESS", "FAILED", name="ai_training_run_status")
ai_training_run_status_column = postgresql.ENUM(
    "PENDING", "RUNNING", "SUCCESS", "FAILED", name="ai_training_run_status", create_type=False
)


def upgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"
    if is_postgres:
        ai_training_run_status.create(bind, checkfirst=True)
        status_column_type = ai_training_run_status_column
    else:
        status_column_type = sa.String(length=16)

    op.create_table(
        "ai_training_samples",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("count", sa.Integer(), nullable=False),
        sa.Column("image_path", sa.String(length=1024), nullable=False),
        sa.Column("original_name", sa.String(length=255), nullable=True),
        sa.Column("mime_type", sa.String(length=128), nullable=True),
        sa.Column("file_size_bytes", sa.Integer(), nullable=True),
        sa.Column("created_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_ai_training_samples_count"), "ai_training_samples", ["count"], unique=False)

    op.create_table(
        "ai_training_runs",
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("status", status_column_type, nullable=False, server_default="PENDING"),
        sa.Column("started_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("completed_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("gate_exact_min", sa.Float(), nullable=False, server_default="0.95"),
        sa.Column("gate_passed", sa.Boolean(), nullable=True),
        sa.Column("promoted", sa.Boolean(), nullable=False, server_default=sa.false()),
        sa.Column("active_model_path", sa.String(length=1024), nullable=True),
        sa.Column("candidate_model_path", sa.String(length=1024), nullable=True),
        sa.Column("report_path", sa.String(length=1024), nullable=True),
        sa.Column("summary_json", sa.JSON(), nullable=True),
        sa.Column("error_message", sa.Text(), nullable=True),
        sa.Column("created_by_user_id", sa.String(length=36), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["created_by_user_id"], ["users.id"]),
        sa.PrimaryKeyConstraint("id"),
    )
    op.create_index(op.f("ix_ai_training_runs_status"), "ai_training_runs", ["status"], unique=False)


def downgrade() -> None:
    bind = op.get_bind()
    is_postgres = bind.dialect.name == "postgresql"

    op.drop_index(op.f("ix_ai_training_runs_status"), table_name="ai_training_runs")
    op.drop_table("ai_training_runs")
    op.drop_index(op.f("ix_ai_training_samples_count"), table_name="ai_training_samples")
    op.drop_table("ai_training_samples")

    if is_postgres:
        ai_training_run_status.drop(bind, checkfirst=True)
