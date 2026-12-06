"""Remember the preferred display image and whether the edit was framed."""

import sqlalchemy as sa
from alembic import op

revision = "0017_item_photo_display"
down_revision = "0016_item_image_edits"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("item_image_edits", sa.Column("preferred", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column("item_image_edits", sa.Column("framed", sa.Boolean(), server_default=sa.false(), nullable=False))
    op.add_column("item_image_edits", sa.Column("uncropped_path", sa.String(512)))


def downgrade() -> None:
    op.drop_column("item_image_edits", "uncropped_path")
    op.drop_column("item_image_edits", "framed")
    op.drop_column("item_image_edits", "preferred")
