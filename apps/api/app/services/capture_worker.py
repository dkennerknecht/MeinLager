import asyncio
import logging
from datetime import UTC, datetime, timedelta
from uuid import uuid4

from sqlalchemy import and_, or_, select, update

from app.core.config import settings
from app.core.database import SessionLocal
from app.integrations.capture_vision import suggest_capture_title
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
        draft.suggestion_status = "processing"
        draft.suggestion_started_at = now
        draft.suggestion_claim = claim
        db.commit()

    title = None
    try:
        title = suggest_capture_title((settings.upload_root / relative_path).read_bytes())
        status = "suggested" if title else "unknown"
    except Exception as error:
        logger.warning("Capture title suggestion failed (%s).", type(error).__name__)
        status = "failed"

    with SessionLocal() as db:
        db.execute(
            update(CaptureDraft)
            .where(CaptureDraft.id == draft_id, CaptureDraft.suggestion_claim == claim)
            .values(suggestion_status=status, suggested_title=title, suggestion_claim=None, suggestion_started_at=None)
        )
        db.commit()
    return True


async def run_capture_worker(stop: asyncio.Event) -> None:
    while not stop.is_set():
        try:
            if await asyncio.to_thread(process_next_capture):
                continue
        except Exception:
            logger.exception("Capture queue unavailable.")
        try:
            await asyncio.wait_for(stop.wait(), timeout=3)
        except TimeoutError:
            pass
