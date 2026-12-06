"""Support optional detail photos and specification suggestions in capture drafts."""

import sqlalchemy as sa
from alembic import op

revision = "0018_capture_detail_photos"
down_revision = "0017_item_photo_display"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("capture_drafts", sa.Column("suggested_description", sa.Text()))
    op.create_table(
        "capture_detail_photos",
        sa.Column("id", sa.String(36), primary_key=True),
        sa.Column("draft_id", sa.String(36), sa.ForeignKey("capture_drafts.id", ondelete="CASCADE"), nullable=False),
        sa.Column("relative_path", sa.String(512), nullable=False),
        sa.Column("file_size", sa.BigInteger(), nullable=False),
        sa.Column("position", sa.Integer(), nullable=False),
        sa.UniqueConstraint("draft_id", "position", name="uq_capture_detail_position"),
    )


def downgrade() -> None:
    op.drop_table("capture_detail_photos")
    op.drop_column("capture_drafts", "suggested_description")
