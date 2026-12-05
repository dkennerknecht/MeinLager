from datetime import UTC, datetime, timedelta

from fastapi import Response, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import api_error
from app.core.security import create_session_token, hash_password, normalize_email, session_token_digest, verify_password
from app.models.auth_session import AuthSession
from app.models.user import User


def lock_user_for_auth_update(db: Session, user_id: str) -> User | None:
    stmt = select(User).where(User.id == user_id).with_for_update().execution_options(populate_existing=True)
    return db.scalar(stmt)


def revoke_user_sessions(db: Session, user_id: str) -> None:
    db.execute(delete(AuthSession).where(AuthSession.user_id == user_id))


class AuthService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def login(self, email: str, password: str, response: Response, previous_token: str | None) -> User:
        # Serialize issuance with password changes and account deactivation.
        user = self.db.scalar(select(User).where(User.email == normalize_email(email)).with_for_update())
        if not user or not user.is_active or not verify_password(password, user.password_hash):
            raise api_error(status.HTTP_401_UNAUTHORIZED, "AUTH_INVALID_CREDENTIALS", "Invalid email or password.")
        self._revoke_session(previous_token, user.id)
        return self._issue_session(user, response)

    def _issue_session(self, user: User, response: Response) -> User:
        now = datetime.now(UTC)
        ttl = settings.session_ttl_seconds
        token, digest = create_session_token()
        self.db.execute(delete(AuthSession).where(AuthSession.user_id == user.id, AuthSession.expires_at <= now))
        self.db.add(AuthSession(token_digest=digest, user_id=user.id, expires_at=now + timedelta(seconds=ttl)))
        self.db.commit()
        response.set_cookie(
            key=settings.session_cookie_name,
            value=token,
            max_age=ttl,
            httponly=True,
            secure=settings.secure_cookies,
            samesite="lax",
            path="/",
        )
        response.headers["Cache-Control"] = "no-store"
        return user

    def _revoke_session(self, token: str | None, user_id: str | None = None) -> None:
        digest = session_token_digest(token)
        if digest is not None:
            stmt = delete(AuthSession).where(AuthSession.token_digest == digest)
            if user_id is not None:
                stmt = stmt.where(AuthSession.user_id == user_id)
            self.db.execute(stmt)

    def logout(self, response: Response, token: str | None) -> None:
        self._revoke_session(token)
        self.db.commit()
        response.delete_cookie(
            settings.session_cookie_name, path="/", httponly=True, secure=settings.secure_cookies, samesite="lax"
        )
        response.headers["Cache-Control"] = "no-store"

    def change_password(self, user_id: str, current_password: str, new_password: str, response: Response) -> User:
        user = lock_user_for_auth_update(self.db, user_id)
        if not user or not user.is_active or not verify_password(current_password, user.password_hash):
            raise api_error(status.HTTP_401_UNAUTHORIZED, "AUTH_INVALID_CREDENTIALS", "Current password is invalid.")
        user.password_hash = hash_password(new_password)
        user.must_change_password = False
        revoke_user_sessions(self.db, user.id)
        return self._issue_session(user, response)
