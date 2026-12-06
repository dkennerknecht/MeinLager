"""Add an article number and editable capture draft fields."""

import sqlalchemy as sa
from alembic import op

revision = "0019_capture_item_fields"
down_revision = "0018_capture_detail_photos"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("items", sa.Column("article_number", sa.String(120)))
    op.add_column("capture_drafts", sa.Column("entry", sa.JSON()))


def downgrade() -> None:
    op.drop_column("capture_drafts", "entry")
    op.drop_column("items", "article_number")
