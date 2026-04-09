from pydantic import BaseModel


class LoginRequest(BaseModel):
    email: str
    password: str


class UserResponse(BaseModel):
    id: str
    email: str
    is_active: bool
    must_change_password: bool = False


class RoleResponse(BaseModel):
    id: str
    name: str


class SessionResponse(BaseModel):
    user: UserResponse
    roles: list[RoleResponse]
