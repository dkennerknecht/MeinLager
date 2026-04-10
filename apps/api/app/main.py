from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings
from app.core.logging import configure_logging
from app.routers import admin_ai_training, admin_backups, admin_users, ai, auth, custom_fields, health, import_export, inventory, items, meta, reservations, storage, technical_fields, users

configure_logging()

app = FastAPI(title="MeinLager API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.web_origin, settings.app_base_url],
    allow_origin_regex=settings.allowed_cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
app.mount("/uploads", StaticFiles(directory=settings.upload_root, check_dir=False), name="uploads")


def _http_error_code(status_code: int) -> str:
    return {
        400: "BAD_REQUEST",
        401: "AUTH_UNAUTHORIZED",
        403: "AUTH_FORBIDDEN",
        404: "NOT_FOUND",
        409: "CONFLICT",
        422: "VALIDATION_ERROR",
    }.get(status_code, "HTTP_ERROR")


def _http_error_message(status_code: int) -> str:
    return {
        400: "Request invalid.",
        401: "Authentication required.",
        403: "Missing required role.",
        404: "Endpoint not found.",
        409: "Request conflicts with current state.",
        422: "Request validation failed.",
    }.get(status_code, "Request failed.")


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(_: Request, exc: RequestValidationError) -> JSONResponse:
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "VALIDATION_ERROR",
                "message": "Request validation failed.",
                "details": exc.errors(),
            }
        },
    )


@app.exception_handler(HTTPException)
@app.exception_handler(StarletteHTTPException)
async def http_exception_handler(_: Request, exc: HTTPException) -> JSONResponse:
    if isinstance(exc.detail, dict) and "error" in exc.detail:
        return JSONResponse(status_code=exc.status_code, content=exc.detail)

    details = exc.detail if exc.detail not in {None, ""} else None
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": _http_error_code(exc.status_code),
                "message": _http_error_message(exc.status_code),
                "details": details,
            }
        },
    )


app.include_router(health.router)
app.include_router(auth.router)
app.include_router(meta.router)
app.include_router(items.router)
app.include_router(storage.router)
app.include_router(reservations.router)
app.include_router(inventory.router)
app.include_router(technical_fields.router)
app.include_router(custom_fields.router)
app.include_router(import_export.router)
app.include_router(ai.router)
app.include_router(users.router)
app.include_router(admin_users.router)
app.include_router(admin_backups.router)
app.include_router(admin_ai_training.router)
