from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import get_current_user, require_role
from app.core.roles import has_required_role
from app.models.capture_draft import CaptureDetailPhoto, CaptureDraft
from app.models.import_export import ExportRun, ExportRunStatus
from app.models.media import ItemImage, ItemImageEdit
from app.models.user import User

router = APIRouter(tags=["media"])

_FILE_HEADERS = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Content-Security-Policy": "default-src 'none'; sandbox",
}


def _not_found() -> HTTPException:
    return HTTPException(404, "File not found.", headers={"Cache-Control": _FILE_HEADERS["Cache-Control"]})


def _path_parts(relative_path: str) -> list[str]:
    parts = relative_path.split("/")
    if len(parts) != 3 or any(part in {"", ".", ".."} or "\\" in part or "\0" in part for part in parts):
        raise _not_found()
    return parts


def _stored_file(parts: list[str]) -> Path:
    try:
        root = settings.upload_root.resolve()
        path = root.joinpath(*parts)
        # Refuse aliases, including links into another namespace inside the upload root.
        if path.resolve(strict=True) != path or not path.is_file():
            raise _not_found()
    except (OSError, RuntimeError):
        raise _not_found() from None
    return path


def _raster_media_type(path: Path) -> str:
    # Do not let the original filename or the upload's declared MIME type control rendering.
    try:
        with path.open("rb") as file:
            header = file.read(256)
    except OSError:
        raise _not_found() from None
    if header.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return "image/webp"
    if header[4:8] == b"ftyp":
        box_size = int.from_bytes(header[:4], "big")
        if header[8:12] in {b"avif", b"avis"} or any(
            header[offset : offset + 4] in {b"avif", b"avis"}
            for offset in range(16, min(box_size, len(header)) - 3, 4)
        ):
            return "image/avif"
    raise _not_found()


@router.get("/uploads/{relative_path:path}", include_in_schema=False)
@router.head("/uploads/{relative_path:path}", include_in_schema=False)
def get_image(relative_path: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)) -> FileResponse:
    parts = _path_parts(relative_path)
    namespace, owner_id, _ = parts
    if namespace == "items":
        if not has_required_role((role.name for role in user.roles), "VIEWER"):
            raise _not_found()
        image_id = db.scalar(
            select(ItemImage.id).where(ItemImage.item_id == owner_id, ItemImage.relative_path == relative_path).limit(1)
        )
        if image_id is None:
            raise _not_found()
    elif namespace == "avatars":
        if owner_id != user.id or relative_path != user.avatar_relative_path:
            raise _not_found()
    elif namespace == "capture":
        if not has_required_role((role.name for role in user.roles), "EDITOR"):
            raise _not_found()
        draft = db.get(CaptureDraft, owner_id)
        if draft is None or draft.owner_id != user.id or draft.published_at is not None:
            raise _not_found()
        if draft.photo_path != relative_path and db.scalar(select(CaptureDetailPhoto.id).where(
            CaptureDetailPhoto.draft_id == draft.id, CaptureDetailPhoto.relative_path == relative_path,
        )) is None:
            raise _not_found()
    elif namespace == "item-edits":
        if not has_required_role((role.name for role in user.roles), "VIEWER"):
            raise _not_found()
        edit = db.get(ItemImageEdit, owner_id)
        if edit is None or edit.status != "ready" or relative_path not in {edit.relative_path, edit.uncropped_path}:
            raise _not_found()
    else:
        raise _not_found()

    path = _stored_file(parts)
    return FileResponse(path, media_type=_raster_media_type(path), headers=_FILE_HEADERS)


@router.get("/api/v1/export/runs/{run_id}/download", response_class=FileResponse)
@router.head("/api/v1/export/runs/{run_id}/download", include_in_schema=False)
def download_export(run_id: str, db: Session = Depends(get_db), user: User = Depends(require_role("VIEWER"))) -> FileResponse:
    relative_path = db.scalar(
        select(ExportRun.stored_file_path).where(
            ExportRun.id == run_id, ExportRun.created_by_user_id == user.id, ExportRun.status == ExportRunStatus.READY
        )
    )
    if relative_path is None:
        raise _not_found()
    parts = _path_parts(relative_path)
    if parts[0] != "exports" or not parts[-1].endswith(".csv"):
        raise _not_found()
    path = _stored_file(parts)
    return FileResponse(path, media_type="text/csv", filename=path.name, headers=_FILE_HEADERS)
