from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy.orm import Session

from app.core.config import settings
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
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)) -> SessionResponse:
    user = AuthService(db).login(payload.email, payload.password, response, request.cookies.get(settings.session_cookie_name))
    return _session_payload(user)


@router.post("/logout")
def logout(request: Request, response: Response, db: Session = Depends(get_db)) -> dict:
    AuthService(db).logout(response, request.cookies.get(settings.session_cookie_name))
    return {"ok": True}


@router.get("/session", response_model=SessionResponse)
def session(response: Response, user=Depends(get_current_user)) -> SessionResponse:
    response.headers["Cache-Control"] = "no-store"
    return _session_payload(user)
