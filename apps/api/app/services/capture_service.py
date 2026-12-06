from datetime import UTC, datetime
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.errors import api_error
from app.models.capture_draft import CaptureDetailPhoto, CaptureDraft
from app.models.media import ItemImage
from app.models.storage import StorageBin, StorageDrawer, StorageShelf
from app.models.user import User
from app.schemas.capture import CaptureBinResponse, CaptureDraftResponse, CaptureEntry, CapturePublishRequest, CaptureTargetKind, CaptureTargetResponse
from app.core.images import write_capture_photo
from app.services.item_service import ItemService


_PAGE_SIZE = 30


def _detail_limit() -> int:
    return max(0, min(4, settings.max_item_images_per_item - 1))


class CaptureService:
    def __init__(self, db: Session, owner: User) -> None:
        self.db = db
        self.owner = owner

    def target(self, kind: CaptureTargetKind, target_id: str) -> tuple[CaptureTargetResponse, dict]:
        drawer = self.db.get(StorageDrawer, target_id) if kind == "drawer" else None
        shelf = drawer.shelf if drawer else self.db.get(StorageShelf, target_id) if kind == "shelf" else None
        if shelf is None:
            raise api_error(404, "CAPTURE_TARGET_NOT_FOUND", "Der Lagerplatz existiert nicht mehr.")
        label = f"{shelf.location.name} / {shelf.label or shelf.code}"
        if drawer is not None:
            label += f" / Schublade {drawer.code}"
        parent = StorageBin.drawer_id == drawer.id if drawer else (
            (StorageBin.shelf_id == shelf.id) & StorageBin.drawer_id.is_(None)
        )
        bins = self.db.scalars(select(StorageBin).where(parent).order_by(StorageBin.code, StorageBin.id))
        return CaptureTargetResponse(kind=kind, id=target_id, label=label, bins=[
            CaptureBinResponse(id=bin_entry.id, label=bin_entry.label or bin_entry.code) for bin_entry in bins
        ]), {
            "location_id": shelf.location_id, "shelf_id": shelf.id, "drawer_id": drawer.id if drawer else None,
        }

    def list_drafts(self, offset: int) -> tuple[list[CaptureDraftResponse], bool]:
        stmt = (
            select(CaptureDraft)
            .options(selectinload(CaptureDraft.detail_photos))
            .where(CaptureDraft.owner_id == self.owner.id, CaptureDraft.published_at.is_(None))
            .order_by(CaptureDraft.created_at.desc(), CaptureDraft.id.desc())
            .offset(offset).limit(_PAGE_SIZE + 1)
        )
        drafts = self.db.scalars(stmt).all()
        return [self.response(draft) for draft in drafts[:_PAGE_SIZE]], len(drafts) > _PAGE_SIZE

    def get(self, draft_id: str, *, lock: bool = False) -> CaptureDraft:
        stmt = select(CaptureDraft).where(CaptureDraft.id == draft_id, CaptureDraft.owner_id == self.owner.id)
        draft = self.db.scalar(stmt.with_for_update() if lock else stmt)
        if draft is None:
            raise api_error(404, "CAPTURE_DRAFT_NOT_FOUND", "Der Entwurf wurde nicht gefunden.")
        return draft

    def existing(self, draft_id: str, kind: CaptureTargetKind, target_id: str) -> CaptureDraft | None:
        draft = self.db.get(CaptureDraft, draft_id)
        if draft is not None and (draft.owner_id != self.owner.id or draft.target_kind != kind or draft.target_id != target_id):
            raise api_error(409, "CAPTURE_ID_CONFLICT", "Diese Aufnahme-ID wurde bereits verwendet.")
        return draft

    def create(self, draft_id: str, kind: CaptureTargetKind, target_id: str, photo: bytes, analyze: bool) -> CaptureDraft:
        existing = self.existing(draft_id, kind, target_id)
        if existing is not None:
            return existing
        target, _ = self.target(kind, target_id)
        relative = f"capture/{draft_id}/photo.jpg"
        draft = CaptureDraft(
            id=draft_id, owner_id=self.owner.id, target_kind=kind, target_id=target_id, target_label=target.label,
            photo_path=relative, photo_size=len(photo),
            suggestion_status="queued" if analyze and settings.capture_ai_available else "disabled",
        )
        self.db.add(draft)
        try:
            self.db.flush()
        except IntegrityError:
            self.db.rollback()
            existing = self.existing(draft_id, kind, target_id)
            if existing is not None:
                return existing
            raise

        path = settings.upload_root / relative
        try:
            write_capture_photo(path, photo)
            self.db.commit()
        except Exception:
            self.db.rollback()
            _remove_photo(path)
            raise
        return draft

    def add_detail(self, draft_id: str, photo_id: str, photo: bytes) -> CaptureDraft:
        draft = self.get(draft_id, lock=True)
        if draft.published_at is not None:
            raise api_error(409, "CAPTURE_ALREADY_PUBLISHED", "Der Entwurf wurde bereits als Artikel angelegt.")
        if any(detail.id == photo_id for detail in draft.detail_photos):
            return draft
        if self.db.get(CaptureDetailPhoto, photo_id) is not None:
            raise api_error(409, "CAPTURE_ID_CONFLICT", "Diese Aufnahme-ID wurde bereits verwendet.")
        if len(draft.detail_photos) >= _detail_limit():
            raise api_error(409, "CAPTURE_DETAIL_LIMIT", "Die maximale Anzahl an Detailfotos ist erreicht.")
        relative = f"capture/{draft.id}/{photo_id}.jpg"
        detail = CaptureDetailPhoto(
            id=photo_id, relative_path=relative, file_size=len(photo), position=len(draft.detail_photos) + 1,
        )
        draft.detail_photos.append(detail)
        if draft.suggestion_status != "disabled":
            draft.suggestion_status = "queued" if settings.capture_ai_available else "failed"
            draft.suggestion_claim = None
            draft.suggestion_started_at = None
            draft.suggested_description = None
        try:
            self.db.flush()
        except IntegrityError as error:
            self.db.rollback()
            raise api_error(409, "CAPTURE_ID_CONFLICT", "Diese Aufnahme-ID wurde bereits verwendet.") from error
        path = settings.upload_root / relative
        try:
            write_capture_photo(path, photo)
            self.db.commit()
        except Exception:
            self.db.rollback()
            _remove_photo(path)
            raise
        return draft

    def save_entry(self, draft_id: str, entry: CaptureEntry) -> CaptureDraft:
        draft = self.get_open(draft_id, lock=True)
        self._entry_assignment(draft, entry)
        draft.entry = entry.model_dump(mode="json", exclude_none=True)
        self.db.commit()
        return draft

    def get_open(self, draft_id: str, *, lock: bool = False) -> CaptureDraft:
        draft = self.get(draft_id, lock=lock)
        if draft.published_at is not None:
            raise api_error(409, "CAPTURE_ALREADY_PUBLISHED", "Der Entwurf wurde bereits als Artikel angelegt.")
        return draft

    def _entry_assignment(self, draft: CaptureDraft, entry: CaptureEntry) -> dict:
        target, assignment = self.target(draft.target_kind, draft.target_id)
        if entry.bin_id:
            bin_id = str(entry.bin_id)
            if not any(bin_entry.id == bin_id for bin_entry in target.bins):
                raise api_error(422, "CAPTURE_BIN_MISMATCH", "Das Fach gehört nicht zum gewählten Lagerplatz.")
            assignment["bin_id"] = bin_id
        return assignment

    def publish(self, draft_id: str, entry: CapturePublishRequest) -> str:
        draft = self.get(draft_id, lock=True)
        if draft.published_at is not None:
            if draft.published_item_id is None:
                raise api_error(409, "CAPTURE_ITEM_REMOVED", "Der bereits angelegte Artikel wurde gelöscht.")
            return draft.published_item_id

        assignment = self._entry_assignment(draft, entry)
        if draft.photo_path is None:
            raise api_error(409, "CAPTURE_PHOTO_MISSING", "Das Foto des Entwurfs fehlt.")
        source = settings.upload_root / draft.photo_path
        if not source.is_file():
            raise api_error(409, "CAPTURE_PHOTO_MISSING", "Das Foto des Entwurfs fehlt.")
        photos = [(source, draft.photo_size, 0)] + [
            (settings.upload_root / detail.relative_path, detail.file_size, detail.position) for detail in draft.detail_photos
        ]
        if any(not path.is_file() for path, _, _ in photos):
            raise api_error(409, "CAPTURE_PHOTO_MISSING", "Ein Foto des Entwurfs fehlt.")
        item = ItemService(self.db).create_item(
            {"name": entry.title, "description": entry.description or None, "article_number": entry.article_number or None,
             "manufacturer": entry.manufacturer, "initial_stock": entry.quantity or None, "unit": "pcs", **assignment},
            self.owner, commit=False,
        )
        destinations = []
        try:
            for path, size, position in photos:
                filename = f"detail-{position}.jpg" if position else "capture.jpg"
                relative = f"items/{item.id}/{filename}"
                destination = settings.upload_root / relative
                destinations.append(destination)
                write_capture_photo(destination, path.read_bytes())
                self.db.add(ItemImage(
                    item_id=item.id, file_name=filename, original_name=f"Detailfoto {position}.jpg" if position else "Aufnahme.jpg",
                    mime_type="image/jpeg", file_size=size, relative_path=relative, position=position,
                    created_by_user_id=self.owner.id,
                ))
            draft.detail_photos.clear()
            draft.photo_path = None
            draft.published_at = datetime.now(UTC)
            draft.published_item_id = item.id
            draft.suggestion_started_at = None
            draft.suggestion_claim = None
            if draft.suggestion_status in ("queued", "processing"):
                draft.suggestion_status = "disabled"
            self.db.commit()
        except Exception:
            self.db.rollback()
            for destination in destinations:
                _remove_photo(destination)
            raise
        for path, _, _ in photos:
            _remove_photo(path)
        return item.id

    def discard(self, draft_id: str) -> None:
        draft = self.get(draft_id, lock=True)
        if draft.published_at is not None:
            raise api_error(409, "CAPTURE_ALREADY_PUBLISHED", "Der Entwurf wurde bereits als Artikel angelegt.")
        path = settings.upload_root / draft.photo_path if draft.photo_path else None
        details = [settings.upload_root / detail.relative_path for detail in draft.detail_photos]
        self.db.delete(draft)
        self.db.commit()
        if path is not None:
            _remove_photo(path)
        for detail in details:
            _remove_photo(detail)

    @staticmethod
    def response(draft: CaptureDraft) -> CaptureDraftResponse:
        return CaptureDraftResponse(
            id=draft.id,
            target=CaptureTargetResponse(kind=draft.target_kind, id=draft.target_id, label=draft.target_label),
            photo_url=f"/uploads/{draft.photo_path}" if draft.photo_path else None,
            suggestion_status=draft.suggestion_status, suggested_title=draft.suggested_title, created_at=draft.created_at,
            published_at=draft.published_at, published_item_id=draft.published_item_id,
            detail_photo_urls=[f"/uploads/{detail.relative_path}" for detail in draft.detail_photos],
            detail_photo_limit=_detail_limit(), suggested_description=draft.suggested_description,
            entry=CaptureEntry.model_validate(draft.entry) if draft.entry is not None else None,
        )


def _remove_photo(path: Path) -> None:
    try:
        path.unlink(missing_ok=True)
        path.parent.rmdir()
    except OSError:
        pass
