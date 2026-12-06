from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import require_role
from app.integrations.openai import OpenAIImageCounter
from app.models.user import User
from app.schemas.capture import (
    CaptureDiscardedResponse,
    CaptureCountResponse,
    CaptureEntry,
    CaptureDraftPage,
    CaptureDraftResponse,
    CapturePublishedResponse,
    CapturePublishRequest,
    CaptureTargetKind,
    CaptureTargetResponse,
)
from app.core.images import normalize_capture_photo
from app.services.capture_service import CaptureService


router = APIRouter(prefix="/api/v1/capture", tags=["capture"])
editor = require_role("EDITOR")


@router.get("/targets/{kind}/{target_id}", response_model=CaptureTargetResponse)
def get_target(kind: CaptureTargetKind, target_id: UUID, db: Session = Depends(get_db), user: User = Depends(editor)):
    target, _ = CaptureService(db, user).target(kind, str(target_id))
    return target


@router.get("/drafts", response_model=CaptureDraftPage)
def list_drafts(offset: int = Query(0, ge=0), db: Session = Depends(get_db), user: User = Depends(editor)):
    drafts, more = CaptureService(db, user).list_drafts(offset)
    return CaptureDraftPage(drafts=drafts, has_more=more, ai_available=settings.capture_ai_available)


@router.post("/drafts", status_code=201, response_model=CaptureDraftResponse)
def create_draft(
    draft_id: UUID = Form(...),
    target_kind: CaptureTargetKind = Form(...),
    target_id: UUID = Form(...),
    analyze: bool = Form(True),
    photo: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(editor),
):
    service = CaptureService(db, user)
    draft = service.existing(str(draft_id), target_kind, str(target_id))
    if draft is None:
        image = normalize_capture_photo(photo.file.read(settings.max_upload_size_mb * 1024 * 1024 + 1))
        draft = service.create(str(draft_id), target_kind, str(target_id), image, analyze)
    return service.response(draft)


@router.post("/drafts/{draft_id}/publish", response_model=CapturePublishedResponse)
def publish_draft(
    draft_id: UUID, payload: CapturePublishRequest, db: Session = Depends(get_db), user: User = Depends(editor),
):
    return CapturePublishedResponse(item_id=CaptureService(db, user).publish(str(draft_id), payload))


@router.get("/drafts/{draft_id}", response_model=CaptureDraftResponse)
def get_draft(draft_id: UUID, db: Session = Depends(get_db), user: User = Depends(editor)):
    service = CaptureService(db, user)
    return service.response(service.get_open(str(draft_id)))


@router.put("/drafts/{draft_id}/entry", response_model=CaptureDraftResponse)
def save_entry(draft_id: UUID, payload: CaptureEntry, db: Session = Depends(get_db), user: User = Depends(editor)):
    service = CaptureService(db, user)
    return service.response(service.save_entry(str(draft_id), payload))


@router.post("/drafts/{draft_id}/count", response_model=CaptureCountResponse)
def count_draft_photo(
    draft_id: UUID, photo: UploadFile = File(...), item_name: str | None = Form(None, max_length=255),
    db: Session = Depends(get_db), user: User = Depends(editor),
):
    CaptureService(db, user).get_open(str(draft_id))
    db.rollback()
    if not settings.openai_api_key:
        raise HTTPException(503, "Fotozählung ohne OpenAI-Zugang nicht verfügbar.")
    content = photo.file.read(settings.max_upload_size_mb * 1024 * 1024 + 1)
    try:
        result = OpenAIImageCounter().count_image(content, photo.content_type or "", item_name=item_name)
    except HTTPException:
        raise
    except Exception as error:
        raise HTTPException(502, "Fotozählung fehlgeschlagen. Die Stückzahl kann manuell eingetragen werden.") from error
    return CaptureCountResponse(quantity=result["result_count"])


@router.post("/drafts/{draft_id}/details", status_code=201, response_model=CaptureDraftResponse)
def add_detail_photo(
    draft_id: UUID, photo_id: UUID = Form(...), photo: UploadFile = File(...),
    db: Session = Depends(get_db), user: User = Depends(editor),
):
    service = CaptureService(db, user)
    service.get(str(draft_id))
    image = normalize_capture_photo(photo.file.read(settings.max_upload_size_mb * 1024 * 1024 + 1))
    return service.response(service.add_detail(str(draft_id), str(photo_id), image))


@router.delete("/drafts/{draft_id}", response_model=CaptureDiscardedResponse)
def discard_draft(draft_id: UUID, db: Session = Depends(get_db), user: User = Depends(editor)):
    CaptureService(db, user).discard(str(draft_id))
    return CaptureDiscardedResponse(deleted=True)
