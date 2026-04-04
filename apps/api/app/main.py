from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.core.config import settings
from app.core.logging import configure_logging
from app.routers import ai, auth, custom_fields, health, import_export, inventory, items, meta, reservations, storage, technical_fields

configure_logging()

app = FastAPI(title="MeinLager API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.web_origin, settings.app_base_url],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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
