import logging
from datetime import UTC, datetime, timedelta
from pathlib import Path
from uuid import uuid4

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal
from app.core.errors import api_error
from app.integrations.item_photo_openai import PhotoEditProviderError, edit_item_photo
from app.models.media import ItemImage, ItemImageEdit
from app.schemas.item_image_edits import ItemImageEditResponse
from app.services.capture_image import normalize_capture_photo, write_capture_photo


logger = logging.getLogger(__name__)
_ERRORS = {
    "unavailable": "Die OpenAI-Bildbearbeitung ist für dieses Projekt nicht verfügbar.",
    "rate_limited": "OpenAI hat die Anfrage begrenzt. Bitte später erneut versuchen.",
    "invalid_result": "OpenAI hat kein verwendbares Bild geliefert.",
    "interrupted": "Die vorige Bearbeitung wurde unterbrochen. Bitte bei Bedarf erneut versuchen.",
    "failed": "Die KI-Aufbereitung ist fehlgeschlagen. Das Original ist weiterhin verfügbar.",
}


def get_item_photo(db: Session, item_id: str, image_id: str, *, lock: bool = False) -> ItemImage:
    stmt = select(ItemImage).where(ItemImage.id == image_id, ItemImage.item_id == item_id)
    image = db.scalar(stmt.with_for_update() if lock else stmt)
    if image is None:
        raise api_error(404, "ITEM_PHOTO_NOT_FOUND", "Das Artikelfoto wurde nicht gefunden.")
    return image


def photo_edit_response(edit: ItemImageEdit | None) -> ItemImageEditResponse:
    return ItemImageEditResponse(
        available=settings.item_photo_ai_available,
        status=edit.status if edit else "not_started",
        edited_url=f"/uploads/{edit.relative_path}" if edit and edit.relative_path else None,
        error=_ERRORS.get(edit.error_code, _ERRORS["failed"]) if edit and edit.error_code else None,
    )


def request_photo_edit(db: Session, item_id: str, image_id: str) -> ItemImageEditResponse:
    # Lock the source row to serialize requests even before an edit row exists.
    get_item_photo(db, item_id, image_id, lock=True)
    edit = db.get(ItemImageEdit, image_id)
    if edit and edit.status in ("queued", "processing", "ready"):
        return photo_edit_response(edit)
    if not settings.item_photo_ai_available:
        raise api_error(503, "ITEM_PHOTO_AI_DISABLED", "Die KI-Aufbereitung ist nicht konfiguriert.")

    if edit is None:
        edit = ItemImageEdit(image_id=image_id)
        db.add(edit)
    edit.status = "queued"
    edit.started_at = None
    edit.error_code = None
    edit.model = settings.item_photo_ai_model
    edit.attempt_id = str(uuid4())
    db.commit()
    return photo_edit_response(edit)


def _read_original(original_path: str) -> bytes:
    root = settings.upload_root.resolve()
    path = root / original_path
    if path.resolve(strict=True) != path or not path.is_file() or not path.is_relative_to(root / "items"):
        raise OSError("Original photo not found.")
    with path.open("rb") as file:
        return file.read(settings.max_upload_size_mb * 1024 * 1024 + 1)


def process_next_photo_edit() -> bool:
    now = datetime.now(UTC)
    with SessionLocal() as db:
        row = db.execute(
            select(ItemImageEdit, ItemImage.relative_path)
            .join(ItemImage, ItemImage.id == ItemImageEdit.image_id)
            .where(or_(
                ItemImageEdit.status == "queued",
                and_(ItemImageEdit.status == "processing", ItemImageEdit.started_at < now - timedelta(minutes=5)),
            ))
            .order_by(ItemImageEdit.created_at, ItemImageEdit.image_id)
            .limit(1).with_for_update(of=ItemImageEdit, skip_locked=True)
        ).one_or_none()
        if row is None:
            return False
        edit, original_path = row
        if edit.status == "processing":
            # Never repeat a potentially billed provider call automatically.
            edit.status = "failed"
            edit.error_code = "interrupted"
            db.commit()
            return True
        image_id, attempt_id, model = edit.image_id, edit.attempt_id, edit.model
        edit.status = "processing"
        edit.started_at = now
        db.commit()

    result = None
    error_code = None
    try:
        photo = normalize_capture_photo(_read_original(original_path))
        result = normalize_capture_photo(edit_item_photo(photo, model))
    except PhotoEditProviderError as error:
        error_code = error.code
    except Exception as error:
        logger.warning("Item photo edit failed (%s).", type(error).__name__)
        error_code = "failed"

    path: Path | None = None
    try:
        with SessionLocal() as db:
            edit = db.scalar(
                select(ItemImageEdit).where(
                    ItemImageEdit.image_id == image_id, ItemImageEdit.attempt_id == attempt_id,
                    ItemImageEdit.status == "processing",
                ).with_for_update()
            )
            if edit is None:
                return True
            if result is None:
                edit.status = "failed"
                edit.error_code = error_code or "failed"
            else:
                relative_path = f"item-edits/{image_id}/{attempt_id}.jpg"
                path = settings.upload_root / relative_path
                write_capture_photo(path, result)
                edit.relative_path = relative_path
                edit.status = "ready"
            edit.started_at = None
            db.commit()
    except Exception:
        if path is not None:
            path.unlink(missing_ok=True)
        raise
    return True
