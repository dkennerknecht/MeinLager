"""add shelf label for storage shelves

Revision ID: 0005_storage_shelf_label
Revises: 0004_user_avatar
Create Date: 2026-04-06 01:00:00
"""

from alembic import op
import sqlalchemy as sa


revision = "0005_storage_shelf_label"
down_revision = "0004_user_avatar"
branch_labels = None
depends_on = None


def _has_column(table_name: str, column_name: str) -> bool:
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    return column_name in {column["name"] for column in inspector.get_columns(table_name)}


def upgrade() -> None:
    if not _has_column("storage_shelves", "label"):
        op.add_column("storage_shelves", sa.Column("label", sa.String(length=120), nullable=True))


def downgrade() -> None:
    if _has_column("storage_shelves", "label"):
        op.drop_column("storage_shelves", "label")
