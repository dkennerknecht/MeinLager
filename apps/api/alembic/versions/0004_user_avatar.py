"""add user avatar

Revision ID: 0004_user_avatar
Revises: 0003_item_image_position
Create Date: 2026-04-05 00:10:00
"""

from alembic import op
import sqlalchemy as sa


revision = "0004_user_avatar"
down_revision = "0003_item_image_position"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("users", sa.Column("avatar_relative_path", sa.String(length=512), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "avatar_relative_path")
