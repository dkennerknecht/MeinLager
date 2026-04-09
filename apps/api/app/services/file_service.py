from fastapi import UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import api_error
from app.integrations.file_storage import LocalFileStorage
from app.models.media import ItemImage
from app.models.user import User
from app.services.audit_service import AuditService


ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/avif"}


class FileService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.storage = LocalFileStorage(settings.upload_dir)

    async def save_item_image(self, item_id: str, upload: UploadFile, actor_user: User | None = None) -> ItemImage:
        content = await upload.read()
        self._validate_image(upload.content_type, len(content))
        file_name, relative_path = self.storage.save_bytes(f"items/{item_id}", upload.filename or "upload.bin", content)
        next_position = int(
            self.db.scalar(select(func.coalesce(func.max(ItemImage.position), -1)).where(ItemImage.item_id == item_id)) or -1
        ) + 1
        image = ItemImage(
            item_id=item_id,
            file_name=file_name,
            original_name=upload.filename or file_name,
            mime_type=upload.content_type or "application/octet-stream",
            file_size=len(content),
            relative_path=relative_path,
            position=next_position,
            created_by_user_id=actor_user.id if actor_user else None,
        )
        self.db.add(image)
        self.db.flush()
        AuditService(self.db).log_event(
            entity_type="item",
            entity_id=item_id,
            action="IMAGE_ADDED",
            actor_user_id=actor_user.id if actor_user else None,
            title="Bild hochgeladen",
            description=upload.filename or file_name,
            meta={"image_id": str(image.id), "file_name": upload.filename or file_name},
        )
        self.db.commit()
        self.db.refresh(image)
        return image

    async def save_user_avatar(self, user_id: str, upload: UploadFile) -> str:
        content = await upload.read()
        self._validate_image(upload.content_type, len(content))
        _, relative_path = self.storage.save_bytes(f"avatars/{user_id}", upload.filename or "avatar.bin", content)
        return relative_path

    def validate_item_image_capacity(self, item_id: str, incoming_count: int) -> None:
        existing_count = int(self.db.scalar(select(func.count()).select_from(ItemImage).where(ItemImage.item_id == item_id)) or 0)
        if existing_count + incoming_count > settings.max_item_images_per_item:
            raise api_error(
                400,
                "ITEM_IMAGE_LIMIT_EXCEEDED",
                f"An item can have at most {settings.max_item_images_per_item} images.",
            )

    def reorder_item_images(self, item_id: str, image_ids: list[str], actor_user: User | None = None) -> list[ItemImage]:
        images = list(self.db.scalars(select(ItemImage).where(ItemImage.item_id == item_id)).all())
        image_map = {str(image.id): image for image in images}
        existing_ids = set(image_map.keys())
        incoming_ids = set(image_ids)
        if not images:
            return []
        if incoming_ids != existing_ids or len(image_ids) != len(images):
            raise api_error(400, "IMAGE_ORDER_INVALID", "Image order must contain every image of the item exactly once.")
        previous_order = [str(image.id) for image in sorted(images, key=lambda image: (image.position, image.created_at))]
        for position, image_id in enumerate(image_ids):
            image_map[image_id].position = position
        AuditService(self.db).log_event(
            entity_type="item",
            entity_id=item_id,
            action="IMAGE_REORDERED",
            actor_user_id=actor_user.id if actor_user else None,
            title="Bildreihenfolge geändert",
            meta={"previous_order": previous_order, "next_order": image_ids},
        )
        self.db.commit()
        return list(self.db.scalars(select(ItemImage).where(ItemImage.item_id == item_id).order_by(ItemImage.position, ItemImage.created_at)).all())

    async def save_runtime_file(self, subdir: str, upload: UploadFile) -> tuple[str, str]:
        content = await upload.read()
        if len(content) > settings.max_upload_size_mb * 1024 * 1024:
            raise api_error(413, "FILE_TOO_LARGE", "Uploaded file exceeds configured size limit.")
        return self.storage.save_bytes(subdir, upload.filename or "upload.bin", content)

    def _validate_image(self, mime_type: str | None, size: int) -> None:
        if mime_type not in ALLOWED_IMAGE_TYPES:
            raise api_error(400, "FILE_VALIDATION_FAILED", "Unsupported image MIME type.")
        if size > settings.max_upload_size_mb * 1024 * 1024:
            raise api_error(413, "FILE_TOO_LARGE", "Uploaded file exceeds configured size limit.")
