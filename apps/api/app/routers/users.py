from fastapi import APIRouter, Depends, Response, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.core.errors import api_error
from app.schemas.user_settings import UserSettingsResponse, UserSettingsUpdate
from app.schemas.users import ChangePasswordRequest, UserProfileResponse
from app.services.auth_service import AuthService
from app.services.file_service import FileService
from app.services.user_settings_service import UserSettingsService

router = APIRouter(prefix="/api/v1/users", tags=["users"])


def _to_schema(settings) -> UserSettingsResponse:
    return UserSettingsResponse(theme_mode=settings.theme_mode.value, theme_plate=settings.theme_plate.value)


def _avatar_url(user) -> str | None:
    return f"/uploads/{user.avatar_relative_path}" if getattr(user, "avatar_relative_path", None) else None


def _to_profile_schema(user) -> UserProfileResponse:
    return UserProfileResponse(
        id=str(user.id),
        email=user.email,
        is_active=user.is_active,
        must_change_password=user.must_change_password,
        avatar_url=_avatar_url(user),
    )


@router.get("/me/profile", response_model=UserProfileResponse)
def get_my_profile(user=Depends(get_current_user)) -> UserProfileResponse:
    return _to_profile_schema(user)


@router.get("/me/settings", response_model=UserSettingsResponse)
def get_my_settings(db: Session = Depends(get_db), user=Depends(get_current_user)) -> UserSettingsResponse:
    settings = UserSettingsService(db).get_or_create_for_user(str(user.id))
    return _to_schema(settings)


@router.put("/me/settings", response_model=UserSettingsResponse)
def update_my_settings(
    payload: UserSettingsUpdate,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> UserSettingsResponse:
    settings = UserSettingsService(db).update_for_user(str(user.id), payload.model_dump())
    return _to_schema(settings)


@router.post("/me/password", response_model=UserProfileResponse)
def change_my_password(
    payload: ChangePasswordRequest,
    response: Response,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> UserProfileResponse:
    updated = AuthService(db).change_password(user.id, payload.current_password, payload.new_password, response)
    return _to_profile_schema(updated)


@router.post("/me/avatar", response_model=UserProfileResponse)
async def upload_my_avatar(
    file: UploadFile,
    db: Session = Depends(get_db),
    user=Depends(get_current_user),
) -> UserProfileResponse:
    if not file.filename:
        raise api_error(400, "AVATAR_REQUIRED", "Avatar file is required.")
    relative_path = await FileService(db).save_user_avatar(str(user.id), file)
    user.avatar_relative_path = relative_path
    db.commit()
    db.refresh(user)
    return _to_profile_schema(user)
