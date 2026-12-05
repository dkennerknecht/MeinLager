"""enforce inventory row and storage bin integrity

Revision ID: 0013_data_integrity
Revises: 0012_ai_training
"""

from alembic import op
import sqlalchemy as sa


revision = "0013_data_integrity"
down_revision = "0012_ai_training"
branch_labels = None
depends_on = None


def upgrade() -> None:
    inspector = sa.inspect(op.get_bind())
    # 0001 uses current model metadata, so some constraints may already exist.
    if "uq_storage_drawer_id_shelf" not in {
        constraint["name"] for constraint in inspector.get_unique_constraints("storage_drawers")
    }:
        with op.batch_alter_table("storage_drawers") as batch:
            batch.create_unique_constraint("uq_storage_drawer_id_shelf", ["id", "shelf_id"])

    bin_checks = {constraint["name"] for constraint in inspector.get_check_constraints("storage_bins")}
    bin_fks = {constraint["name"] for constraint in inspector.get_foreign_keys("storage_bins")}
    with op.batch_alter_table("storage_bins") as batch:
        if "ck_storage_bin_has_parent" not in bin_checks:
            batch.create_check_constraint("ck_storage_bin_has_parent", "shelf_id IS NOT NULL OR drawer_id IS NOT NULL")
        if "fk_storage_bin_drawer_shelf" not in bin_fks:
            batch.create_foreign_key(
                "fk_storage_bin_drawer_shelf", "storage_drawers", ["drawer_id", "shelf_id"], ["id", "shelf_id"],
                ondelete="CASCADE",
            )
    if "uq_storage_bin_shelf_code" not in {index["name"] for index in inspector.get_indexes("storage_bins")}:
        op.create_index(
            "uq_storage_bin_shelf_code", "storage_bins", ["shelf_id", "code"], unique=True,
            postgresql_where=sa.text("drawer_id IS NULL"), sqlite_where=sa.text("drawer_id IS NULL"),
        )

    row_uniques = {constraint["name"] for constraint in inspector.get_unique_constraints("inventory_session_rows")}
    row_checks = {constraint["name"] for constraint in inspector.get_check_constraints("inventory_session_rows")}
    with op.batch_alter_table("inventory_session_rows") as batch:
        if "uq_inventory_row_session_item" not in row_uniques:
            batch.create_unique_constraint("uq_inventory_row_session_item", ["session_id", "item_id"])
        if "ck_inventory_row_counted_stock" not in row_checks:
            batch.create_check_constraint("ck_inventory_row_counted_stock", "counted_stock BETWEEN 0 AND 99999999999.999")


def downgrade() -> None:
    with op.batch_alter_table("inventory_session_rows") as batch:
        batch.drop_constraint("ck_inventory_row_counted_stock", type_="check")
        batch.drop_constraint("uq_inventory_row_session_item", type_="unique")
    op.drop_index("uq_storage_bin_shelf_code", table_name="storage_bins")
    with op.batch_alter_table("storage_bins") as batch:
        batch.drop_constraint("fk_storage_bin_drawer_shelf", type_="foreignkey")
        batch.drop_constraint("ck_storage_bin_has_parent", type_="check")
    with op.batch_alter_table("storage_drawers") as batch:
        batch.drop_constraint("uq_storage_drawer_id_shelf", type_="unique")
