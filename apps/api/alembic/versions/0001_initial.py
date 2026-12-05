"""Initial MeinLager schema as of revision 0001.

Keep this schema independent of the application's current ORM models.
"""

from alembic import op
import sqlalchemy as sa

revision = "0001_initial"
down_revision = None
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table('attribute_sets',
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_attribute_sets_name'), 'attribute_sets', ['name'], unique=True)
    op.create_table('categories',
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('icon_name', sa.String(length=120), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_categories_name'), 'categories', ['name'], unique=True)
    op.create_table('item_types',
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('icon_name', sa.String(length=120), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_item_types_name'), 'item_types', ['name'], unique=True)
    op.create_table('roles',
        sa.Column('name', sa.String(length=50), nullable=False),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_roles_name'), 'roles', ['name'], unique=True)
    op.create_table('storage_locations',
        sa.Column('name', sa.String(length=120), nullable=False),
        sa.Column('code', sa.String(length=80), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('code')
        )
    op.create_table('suggestion_catalogs',
        sa.Column('key', sa.String(length=120), nullable=False),
        sa.Column('label', sa.String(length=120), nullable=False),
        sa.Column('normalization_mode', sa.Enum('CASE_INSENSITIVE', 'EXACT', 'SLUG', name='catalog_normalization_mode'), nullable=False),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_suggestion_catalogs_key'), 'suggestion_catalogs', ['key'], unique=True)
    op.create_table('users',
        sa.Column('email', sa.String(length=255), nullable=False),
        sa.Column('password_hash', sa.String(length=255), nullable=False),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_users_email'), 'users', ['email'], unique=True)
    op.create_table('attribute_set_assignments',
        sa.Column('attribute_set_id', sa.String(length=36), nullable=False),
        sa.Column('category_id', sa.String(length=36), nullable=True),
        sa.Column('item_type_id', sa.String(length=36), nullable=True),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint('category_id IS NOT NULL OR item_type_id IS NOT NULL', name='ck_assignment_has_scope'),
        sa.ForeignKeyConstraint(['attribute_set_id'], ['attribute_sets.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['category_id'], ['categories.id'], ),
        sa.ForeignKeyConstraint(['item_type_id'], ['item_types.id'], ),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_table('attributes',
        sa.Column('attribute_set_id', sa.String(length=36), nullable=False),
        sa.Column('key', sa.String(length=120), nullable=False),
        sa.Column('label', sa.String(length=120), nullable=False),
        sa.Column('data_type', sa.Enum('TEXT', 'NUMBER', 'BOOLEAN', 'SELECT', 'MULTISELECT', 'DATE', name='attribute_data_type'), nullable=False),
        sa.Column('unit', sa.String(length=32), nullable=True),
        sa.Column('required', sa.Boolean(), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('help_text', sa.Text(), nullable=True),
        sa.Column('suggestion_catalog_id', sa.String(length=36), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['attribute_set_id'], ['attribute_sets.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['suggestion_catalog_id'], ['suggestion_catalogs.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('attribute_set_id', 'key', name='uq_attribute_set_key')
        )
    op.create_table('audit_logs',
        sa.Column('actor_user_id', sa.String(length=36), nullable=True),
        sa.Column('entity_type', sa.String(length=120), nullable=False),
        sa.Column('entity_id', sa.String(length=120), nullable=False),
        sa.Column('action', sa.String(length=120), nullable=False),
        sa.Column('payload_json', sa.JSON(), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['actor_user_id'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_audit_logs_entity_id'), 'audit_logs', ['entity_id'], unique=False)
    op.create_index(op.f('ix_audit_logs_entity_type'), 'audit_logs', ['entity_type'], unique=False)
    op.create_table('custom_fields',
        sa.Column('key', sa.String(length=120), nullable=False),
        sa.Column('label', sa.String(length=120), nullable=False),
        sa.Column('data_type', sa.Enum('TEXT', 'NUMBER', 'BOOLEAN', 'SELECT', 'MULTISELECT', 'DATE', name='custom_field_data_type'), nullable=False),
        sa.Column('scope_type', sa.Enum('RESERVATION', 'INVENTORY_ROW', name='custom_field_scope_type'), nullable=False),
        sa.Column('required', sa.Boolean(), nullable=False),
        sa.Column('position', sa.Integer(), nullable=False),
        sa.Column('is_catalog_backed', sa.Boolean(), nullable=False),
        sa.Column('suggestion_catalog_id', sa.String(length=36), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['suggestion_catalog_id'], ['suggestion_catalogs.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('scope_type', 'key', name='uq_custom_field_scope_key')
        )
    op.create_table('export_runs',
        sa.Column('type', sa.Enum('CSV_ITEMS_EXPORT', 'CSV_INVENTORY_EXPORT', 'CSV_LABEL_EXPORT', name='export_run_type'), nullable=False),
        sa.Column('status', sa.Enum('CREATED', 'READY', 'FAILED', name='export_run_status'), nullable=False),
        sa.Column('stored_file_path', sa.String(length=512), nullable=True),
        sa.Column('summary_json', sa.JSON(), nullable=True),
        sa.Column('created_by_user_id', sa.String(length=36), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_table('import_runs',
        sa.Column('type', sa.Enum('CSV_ITEMS_IMPORT', 'CSV_STOCK_IMPORT', 'CSV_STORAGE_IMPORT', name='import_run_type'), nullable=False),
        sa.Column('status', sa.Enum('UPLOADED', 'PARSED', 'VALIDATED', 'APPLIED', 'FAILED', name='import_run_status'), nullable=False),
        sa.Column('original_file_name', sa.String(length=255), nullable=False),
        sa.Column('stored_file_path', sa.String(length=512), nullable=False),
        sa.Column('summary_json', sa.JSON(), nullable=True),
        sa.Column('created_by_user_id', sa.String(length=36), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_table('inventory_sessions',
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('status', sa.Enum('DRAFT', 'REVIEW', 'FINALIZED', 'CANCELLED', name='inventory_session_status'), nullable=False),
        sa.Column('scope_type', sa.Enum('ALL', 'LOCATION', 'SHELF', 'DRAWER', 'BIN', 'CATEGORY', name='inventory_scope_type'), nullable=True),
        sa.Column('scope_ref_id', sa.String(length=120), nullable=True),
        sa.Column('started_by_user_id', sa.String(length=36), nullable=True),
        sa.Column('finalized_by_user_id', sa.String(length=36), nullable=True),
        sa.Column('started_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('finalized_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['finalized_by_user_id'], ['users.id'], ),
        sa.ForeignKeyConstraint(['started_by_user_id'], ['users.id'], ),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_table('items',
        sa.Column('name', sa.String(length=255), nullable=False),
        sa.Column('manufacturer', sa.String(length=255), nullable=True),
        sa.Column('description', sa.Text(), nullable=True),
        sa.Column('category_id', sa.String(length=36), nullable=True),
        sa.Column('item_type_id', sa.String(length=36), nullable=True),
        sa.Column('unit', sa.String(length=32), server_default='pcs', nullable=False),
        sa.Column('minimum_stock', sa.Numeric(precision=14, scale=3), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['category_id'], ['categories.id'], ),
        sa.ForeignKeyConstraint(['item_type_id'], ['item_types.id'], ),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_items_manufacturer'), 'items', ['manufacturer'], unique=False)
    op.create_index(op.f('ix_items_name'), 'items', ['name'], unique=False)
    op.create_table('storage_shelves',
        sa.Column('location_id', sa.String(length=36), nullable=False),
        sa.Column('code', sa.String(length=80), nullable=False),
        sa.Column('level_code', sa.String(length=80), nullable=True),
        sa.Column('row_code', sa.String(length=80), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['location_id'], ['storage_locations.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('location_id', 'code', name='uq_storage_shelf_location_code')
        )
    op.create_table('suggestion_catalog_values',
        sa.Column('catalog_id', sa.String(length=36), nullable=False),
        sa.Column('canonical_value', sa.String(length=255), nullable=False),
        sa.Column('normalized_value', sa.String(length=255), nullable=False),
        sa.Column('aliases_json', sa.JSON(), nullable=True),
        sa.Column('is_active', sa.Boolean(), nullable=False),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['catalog_id'], ['suggestion_catalogs.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('catalog_id', 'normalized_value', name='uq_catalog_normalized_value')
        )
    op.create_table('user_identities',
        sa.Column('user_id', sa.String(length=36), nullable=False),
        sa.Column('provider', sa.String(length=100), nullable=False),
        sa.Column('provider_subject', sa.String(length=255), nullable=False),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('provider', 'provider_subject', name='uq_user_identity_provider_subject')
        )
    op.create_table('user_roles',
        sa.Column('user_id', sa.String(length=36), nullable=False),
        sa.Column('role_id', sa.String(length=36), nullable=False),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.ForeignKeyConstraint(['role_id'], ['roles.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('user_id', 'role_id', name='uq_user_role')
        )
    op.create_table('inventory_session_rows',
        sa.Column('session_id', sa.String(length=36), nullable=False),
        sa.Column('item_id', sa.String(length=36), nullable=False),
        sa.Column('expected_stock', sa.Numeric(precision=14, scale=3), nullable=True),
        sa.Column('counted_stock', sa.Numeric(precision=14, scale=3), nullable=True),
        sa.Column('delta', sa.Numeric(precision=14, scale=3), nullable=True),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('status', sa.Enum('OPEN', 'COUNTED', 'REVIEWED', 'SKIPPED', name='inventory_row_status'), nullable=False),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['item_id'], ['items.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['session_id'], ['inventory_sessions.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_inventory_session_rows_item_id'), 'inventory_session_rows', ['item_id'], unique=False)
    op.create_index(op.f('ix_inventory_session_rows_session_id'), 'inventory_session_rows', ['session_id'], unique=False)
    op.create_table('item_attribute_values',
        sa.Column('item_id', sa.String(length=36), nullable=False),
        sa.Column('attribute_id', sa.String(length=36), nullable=False),
        sa.Column('value_text', sa.Text(), nullable=True),
        sa.Column('value_number', sa.Numeric(precision=14, scale=3), nullable=True),
        sa.Column('value_boolean', sa.Boolean(), nullable=True),
        sa.Column('value_date', sa.String(length=32), nullable=True),
        sa.Column('value_json', sa.JSON(), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['attribute_id'], ['attributes.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['item_id'], ['items.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('item_id', 'attribute_id', name='uq_item_attribute_value')
        )
    op.create_table('item_images',
        sa.Column('item_id', sa.String(length=36), nullable=False),
        sa.Column('file_name', sa.String(length=255), nullable=False),
        sa.Column('original_name', sa.String(length=255), nullable=False),
        sa.Column('mime_type', sa.String(length=120), nullable=False),
        sa.Column('file_size', sa.BigInteger(), nullable=False),
        sa.Column('relative_path', sa.String(length=512), nullable=False),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['item_id'], ['items.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_item_images_item_id'), 'item_images', ['item_id'], unique=False)
    op.create_table('reservations',
        sa.Column('item_id', sa.String(length=36), nullable=False),
        sa.Column('quantity', sa.Numeric(precision=14, scale=3), nullable=False),
        sa.Column('target_type', sa.Enum('PROJECT', 'PERSON', 'OTHER', name='reservation_target_type'), nullable=True),
        sa.Column('target_label', sa.String(length=255), nullable=False),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('status', sa.Enum('ACTIVE', 'RELEASED', 'CONSUMED', 'CANCELLED', name='reservation_status'), nullable=False),
        sa.Column('created_by_user_id', sa.String(length=36), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['users.id'], ),
        sa.ForeignKeyConstraint(['item_id'], ['items.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_reservations_item_id'), 'reservations', ['item_id'], unique=False)
    op.create_table('stock_movements',
        sa.Column('item_id', sa.String(length=36), nullable=False),
        sa.Column('quantity', sa.Numeric(precision=14, scale=3), nullable=False),
        sa.Column('movement_type', sa.Enum('IN', 'OUT', 'CORRECTION', 'TRANSFER', name='stock_movement_type'), nullable=False),
        sa.Column('reason', sa.String(length=120), nullable=False),
        sa.Column('note', sa.Text(), nullable=True),
        sa.Column('created_by_user_id', sa.String(length=36), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['users.id'], ),
        sa.ForeignKeyConstraint(['item_id'], ['items.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_index(op.f('ix_stock_movements_item_id'), 'stock_movements', ['item_id'], unique=False)
    op.create_table('storage_drawers',
        sa.Column('shelf_id', sa.String(length=36), nullable=False),
        sa.Column('code', sa.String(length=80), nullable=False),
        sa.Column('label', sa.String(length=120), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['shelf_id'], ['storage_shelves.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('shelf_id', 'code', name='uq_storage_drawer_shelf_code')
        )
    op.create_table('ai_count_runs',
        sa.Column('item_id', sa.String(length=36), nullable=True),
        sa.Column('inventory_session_row_id', sa.String(length=36), nullable=True),
        sa.Column('source_image_path', sa.String(length=512), nullable=False),
        sa.Column('result_count', sa.Integer(), nullable=True),
        sa.Column('confidence', sa.Float(), nullable=True),
        sa.Column('grouped_result_json', sa.JSON(), nullable=True),
        sa.Column('notes', sa.Text(), nullable=True),
        sa.Column('raw_provider_response_json', sa.JSON(), nullable=True),
        sa.Column('status', sa.Enum('CREATED', 'COMPLETED', 'FAILED', name='ai_count_run_status'), nullable=False),
        sa.Column('created_by_user_id', sa.String(length=36), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['users.id'], ),
        sa.ForeignKeyConstraint(['inventory_session_row_id'], ['inventory_session_rows.id'], ),
        sa.ForeignKeyConstraint(['item_id'], ['items.id'], ),
        sa.PrimaryKeyConstraint('id')
        )
    op.create_table('inventory_row_custom_field_values',
        sa.Column('inventory_row_id', sa.String(length=36), nullable=False),
        sa.Column('custom_field_id', sa.String(length=36), nullable=False),
        sa.Column('value_text', sa.Text(), nullable=True),
        sa.Column('value_number', sa.Numeric(precision=14, scale=3), nullable=True),
        sa.Column('value_boolean', sa.Boolean(), nullable=True),
        sa.Column('value_date', sa.String(length=32), nullable=True),
        sa.Column('value_json', sa.JSON(), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['custom_field_id'], ['custom_fields.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['inventory_row_id'], ['inventory_session_rows.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('inventory_row_id', 'custom_field_id', name='uq_inventory_row_custom_value')
        )
    op.create_table('reservation_custom_field_values',
        sa.Column('reservation_id', sa.String(length=36), nullable=False),
        sa.Column('custom_field_id', sa.String(length=36), nullable=False),
        sa.Column('value_text', sa.Text(), nullable=True),
        sa.Column('value_number', sa.Numeric(precision=14, scale=3), nullable=True),
        sa.Column('value_boolean', sa.Boolean(), nullable=True),
        sa.Column('value_date', sa.String(length=32), nullable=True),
        sa.Column('value_json', sa.JSON(), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['custom_field_id'], ['custom_fields.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['reservation_id'], ['reservations.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('reservation_id', 'custom_field_id', name='uq_reservation_custom_value')
        )
    op.create_table('storage_bins',
        sa.Column('drawer_id', sa.String(length=36), nullable=True),
        sa.Column('shelf_id', sa.String(length=36), nullable=True),
        sa.Column('code', sa.String(length=80), nullable=False),
        sa.Column('label', sa.String(length=120), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['drawer_id'], ['storage_drawers.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['shelf_id'], ['storage_shelves.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('drawer_id', 'code', name='uq_storage_bin_drawer_code')
        )
    op.create_table('item_storage_assignments',
        sa.Column('item_id', sa.String(length=36), nullable=False),
        sa.Column('location_id', sa.String(length=36), nullable=True),
        sa.Column('shelf_id', sa.String(length=36), nullable=True),
        sa.Column('drawer_id', sa.String(length=36), nullable=True),
        sa.Column('bin_id', sa.String(length=36), nullable=True),
        sa.Column('id', sa.String(length=36), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['bin_id'], ['storage_bins.id'], ),
        sa.ForeignKeyConstraint(['drawer_id'], ['storage_drawers.id'], ),
        sa.ForeignKeyConstraint(['item_id'], ['items.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['location_id'], ['storage_locations.id'], ),
        sa.ForeignKeyConstraint(['shelf_id'], ['storage_shelves.id'], ),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('item_id')
        )


def downgrade() -> None:
    op.drop_table('item_storage_assignments')
    op.drop_table('storage_bins')
    op.drop_table('reservation_custom_field_values')
    op.drop_table('inventory_row_custom_field_values')
    op.drop_table('ai_count_runs')
    op.drop_table('storage_drawers')
    op.drop_index(op.f('ix_stock_movements_item_id'), table_name='stock_movements')
    op.drop_table('stock_movements')
    op.drop_index(op.f('ix_reservations_item_id'), table_name='reservations')
    op.drop_table('reservations')
    op.drop_index(op.f('ix_item_images_item_id'), table_name='item_images')
    op.drop_table('item_images')
    op.drop_table('item_attribute_values')
    op.drop_index(op.f('ix_inventory_session_rows_session_id'), table_name='inventory_session_rows')
    op.drop_index(op.f('ix_inventory_session_rows_item_id'), table_name='inventory_session_rows')
    op.drop_table('inventory_session_rows')
    op.drop_table('user_roles')
    op.drop_table('user_identities')
    op.drop_table('suggestion_catalog_values')
    op.drop_table('storage_shelves')
    op.drop_index(op.f('ix_items_name'), table_name='items')
    op.drop_index(op.f('ix_items_manufacturer'), table_name='items')
    op.drop_table('items')
    op.drop_table('inventory_sessions')
    op.drop_table('import_runs')
    op.drop_table('export_runs')
    op.drop_table('custom_fields')
    op.drop_index(op.f('ix_audit_logs_entity_type'), table_name='audit_logs')
    op.drop_index(op.f('ix_audit_logs_entity_id'), table_name='audit_logs')
    op.drop_table('audit_logs')
    op.drop_table('attributes')
    op.drop_table('attribute_set_assignments')
    op.drop_index(op.f('ix_users_email'), table_name='users')
    op.drop_table('users')
    op.drop_index(op.f('ix_suggestion_catalogs_key'), table_name='suggestion_catalogs')
    op.drop_table('suggestion_catalogs')
    op.drop_table('storage_locations')
    op.drop_index(op.f('ix_roles_name'), table_name='roles')
    op.drop_table('roles')
    op.drop_index(op.f('ix_item_types_name'), table_name='item_types')
    op.drop_table('item_types')
    op.drop_index(op.f('ix_categories_name'), table_name='categories')
    op.drop_table('categories')
    op.drop_index(op.f('ix_attribute_sets_name'), table_name='attribute_sets')
    op.drop_table('attribute_sets')
    sa.Enum(name="catalog_normalization_mode").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="attribute_data_type").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="custom_field_data_type").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="custom_field_scope_type").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="export_run_type").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="export_run_status").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="import_run_type").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="import_run_status").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="inventory_session_status").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="inventory_scope_type").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="inventory_row_status").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="reservation_target_type").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="reservation_status").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="stock_movement_type").drop(op.get_bind(), checkfirst=True)
    sa.Enum(name="ai_count_run_status").drop(op.get_bind(), checkfirst=True)
