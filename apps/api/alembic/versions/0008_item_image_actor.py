"""add item image actor

Revision ID: 0008_item_image_actor
Revises: 0007_storage_shelf_layout
Create Date: 2026-04-08 00:00:00
"""

from alembic import op
import sqlalchemy as sa


revision = "0008_item_image_actor"
down_revision = "0007_storage_shelf_layout"
branch_labels = None
depends_on = None


def upgrade() -> None:
    with op.batch_alter_table("item_images") as batch_op:
        batch_op.add_column(sa.Column("created_by_user_id", sa.String(length=36), nullable=True))
        batch_op.create_foreign_key(
            "fk_item_images_created_by_user_id_users",
            "users",
            ["created_by_user_id"],
            ["id"],
            ondelete="SET NULL",
        )


def downgrade() -> None:
    with op.batch_alter_table("item_images") as batch_op:
        batch_op.drop_constraint("fk_item_images_created_by_user_id_users", type_="foreignkey")
        batch_op.drop_column("created_by_user_id")
