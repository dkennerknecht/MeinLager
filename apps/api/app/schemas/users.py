from datetime import datetime

from pydantic import BaseModel, Field


class UserProfileResponse(BaseModel):
    id: str
    email: str
    is_active: bool
    must_change_password: bool = False
    avatar_url: str | None = None


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(min_length=1)
    new_password: str = Field(min_length=8)


class AdminUserResponse(BaseModel):
    id: str
    email: str
    is_active: bool
    must_change_password: bool
    role_name: str | None = None
    created_at: datetime
    updated_at: datetime


class AdminUserCreateRequest(BaseModel):
    email: str
    password: str = Field(min_length=8)
    role_name: str
    must_change_password: bool = True
    is_active: bool = True


class AdminUserUpdateRequest(BaseModel):
    email: str | None = None
    role_name: str | None = None


class AdminUserPasswordResetRequest(BaseModel):
    new_password: str = Field(min_length=8)
    must_change_password: bool = True
