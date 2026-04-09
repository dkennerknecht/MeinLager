"""add item image position

Revision ID: 0003_item_image_position
Revises: 0002_user_settings
Create Date: 2026-04-05 00:00:00
"""

from alembic import op
import sqlalchemy as sa


revision = "0003_item_image_position"
down_revision = "0002_user_settings"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("item_images", sa.Column("position", sa.Integer(), nullable=False, server_default="0"))
    op.execute(
        """
        WITH ranked AS (
            SELECT id, ROW_NUMBER() OVER (PARTITION BY item_id ORDER BY created_at, id) - 1 AS new_position
            FROM item_images
        )
        UPDATE item_images
        SET position = ranked.new_position
        FROM ranked
        WHERE item_images.id = ranked.id
        """
    )


def downgrade() -> None:
    op.drop_column("item_images", "position")
