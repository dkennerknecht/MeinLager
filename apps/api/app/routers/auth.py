from fastapi import APIRouter, Depends, Response
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user
from app.schemas.auth import LoginRequest, RoleResponse, SessionResponse, UserResponse
from app.services.auth_service import AuthService

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


def _session_payload(user) -> SessionResponse:
    return SessionResponse(
        user=UserResponse(
            id=str(user.id),
            email=user.email,
            is_active=user.is_active,
            must_change_password=user.must_change_password,
        ),
        roles=[RoleResponse(id=str(role.id), name=role.name) for role in user.roles],
    )


@router.post("/login", response_model=SessionResponse)
def login(payload: LoginRequest, response: Response, db: Session = Depends(get_db)) -> SessionResponse:
    user = AuthService(db).login(payload.email, payload.password, response)
    return _session_payload(user)


@router.post("/logout")
def logout(response: Response, db: Session = Depends(get_db)) -> dict:
    AuthService(db).logout(response)
    return {"ok": True}


@router.get("/session", response_model=SessionResponse)
def session(user=Depends(get_current_user)) -> SessionResponse:
    return _session_payload(user)
