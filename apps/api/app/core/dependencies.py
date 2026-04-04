from collections.abc import Callable

from fastapi import Depends, Request
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.errors import FORBIDDEN, UNAUTHORIZED
from app.core.security import read_session_token
from app.models.user import User
from app.repositories.user_repository import UserRepository


def get_current_user(request: Request, db: Session = Depends(get_db)) -> User:
    token = request.cookies.get("meinlager_session")
    if not token:
        raise UNAUTHORIZED()
    user_id = read_session_token(token)
    if not user_id:
        raise UNAUTHORIZED()
    user = UserRepository(db).get_by_id(user_id)
    if not user or not user.is_active:
        raise UNAUTHORIZED()
    return user


def require_role(role_name: str) -> Callable:
    def dependency(user: User = Depends(get_current_user)) -> User:
        roles = {role.name for role in user.roles}
        allowed = {"READ": {"READ", "WRITE", "ADMIN"}, "WRITE": {"WRITE", "ADMIN"}, "ADMIN": {"ADMIN"}}
        if roles.isdisjoint(allowed[role_name]):
            raise FORBIDDEN()
        return user

    return dependency
