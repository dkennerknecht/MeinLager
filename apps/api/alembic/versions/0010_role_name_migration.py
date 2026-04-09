"""rename default roles

Revision ID: 0010_role_name_migration
Revises: 0009_user_must_change_password
Create Date: 2026-04-09 00:00:00
"""

from alembic import op
import sqlalchemy as sa


revision = "0010_role_name_migration"
down_revision = "0009_user_must_change_password"
branch_labels = None
depends_on = None


ROLE_RENAMES = {
    "READ": "VIEWER",
    "WRITE": "EDITOR",
    "ADMIN": "ADMINISTRATOR",
}

ROLE_RENAMES_DOWNGRADE = {value: key for key, value in ROLE_RENAMES.items()}


def _fetch_role_id(connection, role_name: str) -> str | None:
    return connection.scalar(sa.text("SELECT id FROM roles WHERE name = :role_name"), {"role_name": role_name})


def _merge_user_role_links(connection, source_role_id: str, target_role_id: str) -> None:
    connection.execute(
        sa.text(
            """
            DELETE FROM user_roles
            WHERE role_id = :source_role_id
              AND user_id IN (
                SELECT user_id FROM user_roles WHERE role_id = :target_role_id
              )
            """
        ),
        {"source_role_id": source_role_id, "target_role_id": target_role_id},
    )
    connection.execute(
        sa.text("UPDATE user_roles SET role_id = :target_role_id WHERE role_id = :source_role_id"),
        {"source_role_id": source_role_id, "target_role_id": target_role_id},
    )


def _apply_renames(renames: dict[str, str]) -> None:
    connection = op.get_bind()
    for source_name, target_name in renames.items():
        source_role_id = _fetch_role_id(connection, source_name)
        if not source_role_id:
            continue
        target_role_id = _fetch_role_id(connection, target_name)
        if target_role_id:
            _merge_user_role_links(connection, source_role_id, target_role_id)
            connection.execute(sa.text("DELETE FROM roles WHERE id = :role_id"), {"role_id": source_role_id})
            continue
        connection.execute(
            sa.text("UPDATE roles SET name = :target_name WHERE id = :source_role_id"),
            {"source_role_id": source_role_id, "target_name": target_name},
        )


def upgrade() -> None:
    _apply_renames(ROLE_RENAMES)


def downgrade() -> None:
    _apply_renames(ROLE_RENAMES_DOWNGRADE)
