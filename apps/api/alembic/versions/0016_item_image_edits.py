"""Store AI editions separately from original item photos."""

import sqlalchemy as sa
from alembic import op

revision = "0016_item_image_edits"
down_revision = "0015_capture_drafts"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "item_image_edits",
        sa.Column("image_id", sa.String(36), sa.ForeignKey("item_images.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("status", sa.String(12), nullable=False),
        sa.Column("relative_path", sa.String(512)),
        sa.Column("model", sa.String(100), nullable=False),
        sa.Column("attempt_id", sa.String(36), nullable=False),
        sa.Column("started_at", sa.DateTime(timezone=True)),
        sa.Column("error_code", sa.String(32)),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False, server_default=sa.func.now()),
        sa.CheckConstraint("status IN ('queued', 'processing', 'ready', 'failed')", name="ck_item_image_edit_status"),
    )
    op.create_index("ix_item_image_edit_queue", "item_image_edits", ["status", "created_at"])


def downgrade() -> None:
    op.drop_index("ix_item_image_edit_queue", table_name="item_image_edits")
    op.drop_table("item_image_edits")
