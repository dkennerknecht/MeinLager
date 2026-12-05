"""Add persistent mobile capture drafts."""

import sqlalchemy as sa
from alembic import op

revision = "0015_capture_drafts"
down_revision = "0014_session_security"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "capture_drafts",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("owner_id", sa.String(36), sa.ForeignKey("users.id", ondelete="SET NULL")),
        sa.Column("target_kind", sa.String(12), nullable=False),
        sa.Column("target_id", sa.String(36), nullable=False),
        sa.Column("target_label", sa.String(400), nullable=False),
        sa.Column("photo_path", sa.String(512)),
        sa.Column("photo_size", sa.BigInteger(), nullable=False),
        sa.Column("suggestion_status", sa.String(12), nullable=False),
        sa.Column("suggested_title", sa.String(255)),
        sa.Column("suggestion_claim", sa.String(36)),
        sa.Column("suggestion_started_at", sa.DateTime(timezone=True)),
        sa.Column("published_at", sa.DateTime(timezone=True)),
        sa.Column("published_item_id", sa.String(36), sa.ForeignKey("items.id", ondelete="SET NULL")),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("target_kind IN ('drawer', 'shelf')", name="ck_capture_draft_target"),
        sa.CheckConstraint(
            "suggestion_status IN ('disabled', 'queued', 'processing', 'suggested', 'unknown', 'failed')",
            name="ck_capture_draft_suggestion",
        ),
    )
    op.create_index("ix_capture_draft_user_created", "capture_drafts", ["owner_id", "created_at"])
    op.create_index("ix_capture_draft_queue", "capture_drafts", ["suggestion_status", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_capture_draft_queue", table_name="capture_drafts")
    op.drop_index("ix_capture_draft_user_created", table_name="capture_drafts")
    op.drop_table("capture_drafts")
