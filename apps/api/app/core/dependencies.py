from collections.abc import Callable
from datetime import UTC, datetime

from fastapi import Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.core.config import settings
from app.core.database import get_db
from app.core.errors import FORBIDDEN, UNAUTHORIZED
from app.core.roles import has_required_role
from app.core.security import session_token_digest
from app.models.auth_session import AuthSession
from app.models.role import UserRole
from app.models.user import User


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    digest = session_token_digest(request.cookies.get(settings.session_cookie_name))
    if digest is None:
        raise UNAUTHORIZED()
    stmt = (
        select(User)
        .join(AuthSession, AuthSession.user_id == User.id)
        .options(joinedload(User.user_roles).joinedload(UserRole.role))
        .where(AuthSession.token_digest == digest, AuthSession.expires_at > datetime.now(UTC), User.is_active.is_(True))
    )
    user = db.scalars(stmt).unique().one_or_none()
    if user is None:
        raise UNAUTHORIZED()
    return user


def require_role(role_name: str) -> Callable:
    def dependency(user: User = Depends(get_current_user)) -> User:
        roles = {role.name for role in user.roles}
        if not has_required_role(roles, role_name):
            raise FORBIDDEN()
        return user

    return dependency
