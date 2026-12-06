import logging
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import and_, or_, select, update

from app.core.config import settings
from app.core.database import SessionLocal
from app.integrations.capture_vision import suggest_capture_details
from app.models.capture_draft import CaptureDraft
from app.models.user import User


logger = logging.getLogger(__name__)


def process_next_capture() -> bool:
    now = datetime.now(UTC)
    claim = str(uuid4())
    with SessionLocal() as db:
        draft = db.scalar(
            select(CaptureDraft)
            .join(User, User.id == CaptureDraft.owner_id)
            .where(
                User.is_active.is_(True),
                CaptureDraft.published_at.is_(None),
                CaptureDraft.photo_path.is_not(None),
                or_(
                    CaptureDraft.suggestion_status == "queued",
                    and_(CaptureDraft.suggestion_status == "processing",
                         CaptureDraft.suggestion_started_at < now - timedelta(minutes=5)),
                ),
            )
            .order_by(CaptureDraft.created_at, CaptureDraft.id).limit(1)
            .with_for_update(of=CaptureDraft, skip_locked=True)
        )
        if draft is None:
            return False
        draft_id, relative_path = draft.id, draft.photo_path
        detail_paths = [detail.relative_path for detail in draft.detail_photos]
        draft.suggestion_status = "processing"
        draft.suggestion_started_at = now
        draft.suggestion_claim = claim
        db.commit()

    title = None
    description = None
    try:
        result = suggest_capture_details(
            (settings.upload_root / relative_path).read_bytes(),
            [(settings.upload_root / path).read_bytes() for path in detail_paths],
        )
        title, description = result.title, result.description
        status = "suggested" if title or description else "unknown"
    except Exception as error:
        logger.warning("Capture title suggestion failed (%s).", type(error).__name__)
        status = "failed"

    with SessionLocal() as db:
        db.execute(
            update(CaptureDraft)
            .where(CaptureDraft.id == draft_id, CaptureDraft.suggestion_claim == claim)
            .values(
                suggestion_status=status, suggested_title=title, suggested_description=description,
                suggestion_claim=None, suggestion_started_at=None,
            )
        )
        db.commit()
    return True
