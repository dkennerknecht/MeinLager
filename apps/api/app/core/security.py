from datetime import UTC, datetime
from uuid import UUID

from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError
from itsdangerous import BadSignature, URLSafeSerializer

from app.core.config import settings

password_hasher = PasswordHasher()


def normalize_email(email: str) -> str:
    return email.strip().lower()


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return password_hasher.verify(password_hash, password)
    except VerifyMismatchError:
        return False


def _serializer() -> URLSafeSerializer:
    return URLSafeSerializer(settings.session_secret, salt="meinlager-session")


def create_session_token(user_id: UUID) -> str:
    return _serializer().dumps(
        {"user_id": str(user_id), "issued_at": datetime.now(UTC).isoformat()}
    )


def read_session_token(token: str) -> UUID | None:
    try:
        payload = _serializer().loads(token)
    except BadSignature:
        return None
    try:
        return UUID(payload["user_id"])
    except (KeyError, ValueError, TypeError):
        return None
