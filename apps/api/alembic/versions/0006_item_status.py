"""add item status

Revision ID: 0006_item_status
Revises: 0005_storage_shelf_label
Create Date: 2026-04-06 12:30:00
"""

from alembic import op
import sqlalchemy as sa


revision = "0006_item_status"
down_revision = "0005_storage_shelf_label"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("items", sa.Column("status", sa.String(length=32), nullable=False, server_default="INCOMING"))
    op.create_index("ix_items_status", "items", ["status"], unique=False)
    op.execute(
        """
        UPDATE items
        SET status = CASE
            WHEN EXISTS (
                SELECT 1
                FROM item_storage_assignments isa
                WHERE isa.item_id = items.id
                  AND (isa.shelf_id IS NOT NULL OR isa.drawer_id IS NOT NULL OR isa.bin_id IS NOT NULL)
            ) THEN 'STORED'
            ELSE 'INCOMING'
        END
        """
    )


def downgrade() -> None:
    op.drop_index("ix_items_status", table_name="items")
    op.drop_column("items", "status")
