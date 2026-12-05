import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.config import settings
from app.core.logging import configure_logging
from app.routers import admin_ai_training, admin_backups, admin_users, ai, auth, capture, custom_fields, health, import_export, inventory, item_image_edits, items, media, meta, reservations, storage, technical_fields, users
from app.services.capture_worker import process_next_capture
from app.services.item_photo_edits import process_next_photo_edit
from app.services.job_runner import run_job_worker

configure_logging()

@asynccontextmanager
async def lifespan(_: FastAPI):
    if settings.environment == "test":
        yield
        return
    stop = asyncio.Event()
    workers = []
    if settings.capture_ai_available:
        workers.append(asyncio.create_task(run_job_worker(stop, process_next_capture, "capture suggestions")))
    if settings.item_photo_ai_available:
        workers.append(asyncio.create_task(run_job_worker(stop, process_next_photo_edit, "item photo edits")))
    try:
        yield
    finally:
        stop.set()
        await asyncio.gather(*workers)


app = FastAPI(title="MeinLager API", version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.web_origin, settings.app_base_url],
    allow_origin_regex=settings.allowed_cors_origin_regex,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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
        return JSONResponse(status_code=exc.status_code, content=exc.detail, headers=exc.headers)

    details = exc.detail if exc.detail is not None and exc.detail != "" else None
    return JSONResponse(
        status_code=exc.status_code,
        headers=exc.headers,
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
app.include_router(capture.router)
app.include_router(meta.router)
app.include_router(items.router)
app.include_router(item_image_edits.router)
app.include_router(storage.router)
app.include_router(reservations.router)
app.include_router(inventory.router)
app.include_router(technical_fields.router)
app.include_router(custom_fields.router)
app.include_router(import_export.router)
app.include_router(media.router)
app.include_router(ai.router)
app.include_router(users.router)
app.include_router(admin_users.router)
app.include_router(admin_backups.router)
app.include_router(admin_ai_training.router)
