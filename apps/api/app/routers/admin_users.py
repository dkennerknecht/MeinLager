from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.core.roles import get_effective_role_name
from app.schemas.users import AdminUserCreateRequest, AdminUserPasswordResetRequest, AdminUserResponse, AdminUserUpdateRequest
from app.services.user_management_service import UserManagementService

router = APIRouter(prefix="/api/v1/admin/users", tags=["admin-users"])


def _to_schema(user) -> AdminUserResponse:
    return AdminUserResponse(
        id=str(user.id),
        email=user.email,
        is_active=user.is_active,
        must_change_password=user.must_change_password,
        role_name=get_effective_role_name(role.name for role in user.roles),
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


@router.get("", response_model=list[AdminUserResponse])
def list_users(db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    return [_to_schema(user) for user in UserManagementService(db).list_users()]


@router.get("/{user_id}", response_model=AdminUserResponse)
def get_user(user_id: str, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    return _to_schema(UserManagementService(db).get_user(user_id))


@router.post("", response_model=AdminUserResponse)
def create_user(payload: AdminUserCreateRequest, db: Session = Depends(get_db), actor_user=Depends(require_role("ADMINISTRATOR"))):
    user = UserManagementService(db).create_user(
        email=payload.email,
        password=payload.password,
        role_name=payload.role_name,
        must_change_password=payload.must_change_password,
        is_active=payload.is_active,
        actor_user=actor_user,
    )
    return _to_schema(user)


@router.patch("/{user_id}", response_model=AdminUserResponse)
def update_user(user_id: str, payload: AdminUserUpdateRequest, db: Session = Depends(get_db), actor_user=Depends(require_role("ADMINISTRATOR"))):
    user = UserManagementService(db).update_user(user_id, payload.model_dump(exclude_unset=True), actor_user)
    return _to_schema(user)


@router.post("/{user_id}/activate", response_model=AdminUserResponse)
def activate_user(user_id: str, db: Session = Depends(get_db), actor_user=Depends(require_role("ADMINISTRATOR"))):
    return _to_schema(UserManagementService(db).activate_user(user_id, actor_user))


@router.post("/{user_id}/deactivate", response_model=AdminUserResponse)
def deactivate_user(user_id: str, db: Session = Depends(get_db), actor_user=Depends(require_role("ADMINISTRATOR"))):
    return _to_schema(UserManagementService(db).deactivate_user(user_id, actor_user))


@router.post("/{user_id}/password", response_model=AdminUserResponse)
def reset_password(
    user_id: str,
    payload: AdminUserPasswordResetRequest,
    db: Session = Depends(get_db),
    actor_user=Depends(require_role("ADMINISTRATOR")),
):
    user = UserManagementService(db).reset_password(user_id, payload.new_password, payload.must_change_password, actor_user)
    return _to_schema(user)
