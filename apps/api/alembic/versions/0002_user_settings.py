"""user settings

Revision ID: 0002_user_settings
Revises: 0001_initial
Create Date: 2026-04-04 00:30:00
"""

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql


revision = "0002_user_settings"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


theme_mode_enum = sa.Enum("LIGHT", "DARK", "SYSTEM", name="theme_mode_enum")
theme_plate_enum = sa.Enum("DEFAULT", "RED", "ORANGE", "YELLOW", "GREEN", "LILLA", name="theme_plate_enum")
theme_mode_column_enum = postgresql.ENUM("LIGHT", "DARK", "SYSTEM", name="theme_mode_enum", create_type=False)
theme_plate_column_enum = postgresql.ENUM("DEFAULT", "RED", "ORANGE", "YELLOW", "GREEN", "LILLA", name="theme_plate_enum", create_type=False)


def upgrade() -> None:
    bind = op.get_bind()
    theme_mode_enum.create(bind, checkfirst=True)
    theme_plate_enum.create(bind, checkfirst=True)
    op.create_table(
        "user_settings",
        sa.Column("user_id", sa.String(length=36), nullable=False),
        sa.Column("theme_mode", theme_mode_column_enum, nullable=False, server_default="SYSTEM"),
        sa.Column("theme_plate", theme_plate_column_enum, nullable=False, server_default="DEFAULT"),
        sa.Column("id", sa.String(length=36), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=True, server_default=sa.func.now()),
        sa.Column("updated_at", sa.DateTime(timezone=True), nullable=True, server_default=sa.func.now()),
        sa.ForeignKeyConstraint(["user_id"], ["users.id"], ondelete="CASCADE"),
        sa.PrimaryKeyConstraint("id"),
        sa.UniqueConstraint("user_id", name="uq_user_settings_user_id"),
    )


def downgrade() -> None:
    bind = op.get_bind()
    op.drop_table("user_settings")
    theme_plate_enum.drop(bind, checkfirst=True)
    theme_mode_enum.drop(bind, checkfirst=True)
