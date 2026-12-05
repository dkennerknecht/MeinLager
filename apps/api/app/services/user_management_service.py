from __future__ import annotations

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.core.roles import get_effective_role_name, normalize_role_name
from app.core.security import hash_password, normalize_email
from app.models.role import Role, UserRole
from app.models.user import User
from app.repositories.user_repository import UserRepository
from app.services.audit_service import AuditService
from app.services.auth_service import lock_user_for_auth_update, revoke_user_sessions


class UserManagementService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.users = UserRepository(db)
        self.audit = AuditService(db)

    def list_users(self) -> list[User]:
        return self.users.list_all()

    def get_user(self, user_id: str) -> User:
        user = self.users.get_by_id(user_id)
        if not user:
            raise api_error(404, "USER_NOT_FOUND", "User not found.")
        return user

    def create_user(
        self,
        *,
        email: str,
        password: str,
        role_name: str,
        actor_user: User,
        must_change_password: bool = True,
        is_active: bool = True,
    ) -> User:
        normalized_email = normalize_email(email)
        if self.users.get_by_email(normalized_email):
            raise api_error(409, "USER_EMAIL_EXISTS", "Email address is already assigned.")
        role = self._get_role(role_name)
        user = User(
            email=normalized_email,
            password_hash=hash_password(password),
            is_active=is_active,
            must_change_password=must_change_password,
        )
        self.db.add(user)
        self.db.flush()
        self._assign_single_role(user, role)
        self.audit.log_event(
            entity_type="user",
            entity_id=str(user.id),
            action="USER_CREATED",
            actor_user_id=actor_user.id,
            title="Benutzer erstellt",
            description=normalized_email,
            changes=[
                {"field": "role_name", "label": "Rolle", "before": None, "after": role.name},
                {"field": "is_active", "label": "Aktiv", "before": None, "after": "Ja" if is_active else "Nein"},
                {
                    "field": "must_change_password",
                    "label": "Passwortwechsel erforderlich",
                    "before": None,
                    "after": "Ja" if must_change_password else "Nein",
                },
            ],
        )
        self.db.commit()
        return self.get_user(str(user.id))

    def update_user(self, user_id: str, payload: dict, actor_user: User) -> User:
        user = self.get_user(user_id)
        previous_email = user.email
        previous_role_name = self._effective_role_name(user)
        changes: list[dict] = []

        if "email" in payload and payload["email"] is not None:
            normalized_email = normalize_email(payload["email"])
            existing = self.users.get_by_email(normalized_email)
            if existing and str(existing.id) != str(user.id):
                raise api_error(409, "USER_EMAIL_EXISTS", "Email address is already assigned.")
            if normalized_email != user.email:
                user.email = normalized_email
                changes.append({"field": "email", "label": "E-Mail", "before": previous_email, "after": normalized_email})

        next_role_name = payload.get("role_name")
        if next_role_name is not None:
            normalized_next_role_name = normalize_role_name(next_role_name)
            if previous_role_name == "ADMINISTRATOR" and normalized_next_role_name != "ADMINISTRATOR" and user.is_active:
                self._assert_another_active_admin_exists(user.id)
            role = self._get_role(next_role_name)
            self._assign_single_role(user, role)
            if role.name != previous_role_name:
                changes.append({"field": "role_name", "label": "Rolle", "before": previous_role_name, "after": role.name})
        elif len(user.roles) > 1:
            self._normalize_roles(user)

        if changes:
            self.audit.log_event(
                entity_type="user",
                entity_id=str(user.id),
                action="USER_UPDATED",
                actor_user_id=actor_user.id,
                title="Benutzer aktualisiert",
                description=user.email,
                changes=changes,
            )
        self.db.commit()
        return self.get_user(user_id)

    def activate_user(self, user_id: str, actor_user: User) -> User:
        user = self.get_user(user_id)
        if len(user.roles) > 1:
            self._normalize_roles(user)
        if not user.is_active:
            user.is_active = True
            self.audit.log_event(
                entity_type="user",
                entity_id=str(user.id),
                action="USER_ACTIVATED",
                actor_user_id=actor_user.id,
                title="Benutzer aktiviert",
                description=user.email,
            )
        self.db.commit()
        return self.get_user(user_id)

    def deactivate_user(self, user_id: str, actor_user: User) -> User:
        user = self._get_user_for_auth_update(user_id)
        if str(user.id) == str(actor_user.id):
            raise api_error(400, "USER_SELF_DEACTIVATE_FORBIDDEN", "Users cannot deactivate themselves.")
        if len(user.roles) > 1:
            self._normalize_roles(user)
        if user.is_active and self._effective_role_name(user) == "ADMINISTRATOR":
            self._assert_another_active_admin_exists(user.id)
        if user.is_active:
            user.is_active = False
            revoke_user_sessions(self.db, user.id)
            self.audit.log_event(
                entity_type="user",
                entity_id=str(user.id),
                action="USER_DEACTIVATED",
                actor_user_id=actor_user.id,
                title="Benutzer deaktiviert",
                description=user.email,
            )
        self.db.commit()
        return self.get_user(user_id)

    def reset_password(self, user_id: str, new_password: str, must_change_password: bool, actor_user: User) -> User:
        user = self._get_user_for_auth_update(user_id)
        if str(user.id) == str(actor_user.id):
            raise api_error(400, "USER_SELF_PASSWORD_RESET_FORBIDDEN", "Use the personal password change endpoint for your own account.")
        if len(user.roles) > 1:
            self._normalize_roles(user)
        user.password_hash = hash_password(new_password)
        user.must_change_password = must_change_password
        revoke_user_sessions(self.db, user.id)
        self.audit.log_event(
            entity_type="user",
            entity_id=str(user.id),
            action="USER_PASSWORD_RESET",
            actor_user_id=actor_user.id,
            title="Passwort zurückgesetzt",
            description=user.email,
            changes=[
                {
                    "field": "must_change_password",
                    "label": "Passwortwechsel erforderlich",
                    "before": None,
                    "after": "Ja" if must_change_password else "Nein",
                }
            ],
        )
        self.db.commit()
        return self.get_user(user_id)

    def _get_user_for_auth_update(self, user_id: str) -> User:
        user = lock_user_for_auth_update(self.db, user_id)
        if user is None:
            raise api_error(404, "USER_NOT_FOUND", "User not found.")
        return user

    def _assign_single_role(self, user: User, role: Role) -> None:
        for link in list(user.user_roles):
            self.db.delete(link)
        self.db.flush()
        user.user_roles = [UserRole(user_id=user.id, role_id=role.id)]
        self.db.flush()

    def _normalize_roles(self, user: User) -> None:
        effective_role_name = self._effective_role_name(user) or "VIEWER"
        self._assign_single_role(user, self._get_role(effective_role_name))

    def _effective_role_name(self, user: User) -> str | None:
        return get_effective_role_name(role.name for role in user.roles)

    def _get_role(self, role_name: str) -> Role:
        normalized_role_name = normalize_role_name(role_name)
        role = self.users.get_role_by_name(normalized_role_name) if normalized_role_name else None
        if not role:
            raise api_error(400, "ROLE_INVALID", "Role is invalid.")
        return role

    def _assert_another_active_admin_exists(self, excluded_user_id: str) -> None:
        active_admin_count = self.db.scalar(
            select(func.count(func.distinct(User.id)))
            .select_from(User)
            .join(UserRole, UserRole.user_id == User.id)
            .join(Role, Role.id == UserRole.role_id)
            .where(User.is_active.is_(True), Role.name == "ADMINISTRATOR", User.id != excluded_user_id)
        )
        if not active_admin_count:
            raise api_error(400, "LAST_ACTIVE_ADMIN_REQUIRED", "At least one active admin user must remain.")
