from __future__ import annotations

from uuid import UUID

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.role import Role, UserRole
from app.models.user import User


class UserRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_by_email(self, email: str) -> User | None:
        stmt = select(User).options(joinedload(User.user_roles).joinedload(UserRole.role)).where(User.email == email)
        return self.db.scalars(stmt).unique().first()

    def get_by_id(self, user_id: UUID) -> User | None:
        stmt = select(User).options(joinedload(User.user_roles).joinedload(UserRole.role)).where(User.id == str(user_id))
        return self.db.scalars(stmt).unique().first()

    def list_all(self) -> list[User]:
        stmt = select(User).options(joinedload(User.user_roles).joinedload(UserRole.role)).order_by(User.created_at.desc(), User.email.asc())
        return list(self.db.scalars(stmt).unique().all())

    def get_role_by_name(self, name: str) -> Role | None:
        return self.db.scalar(select(Role).where(Role.name == name))
