from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import api_error
from app.integrations.file_storage import LocalFileStorage
from app.models.media import ItemImage


ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}


class FileService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.storage = LocalFileStorage(settings.upload_dir)

    async def save_item_image(self, item_id: str, upload: UploadFile) -> ItemImage:
        content = await upload.read()
        self._validate_image(upload.content_type, len(content))
        file_name, relative_path = self.storage.save_bytes(f"items/{item_id}", upload.filename or "upload.bin", content)
        image = ItemImage(
            item_id=item_id,
            file_name=file_name,
            original_name=upload.filename or file_name,
            mime_type=upload.content_type or "application/octet-stream",
            file_size=len(content),
            relative_path=relative_path,
        )
        self.db.add(image)
        self.db.commit()
        self.db.refresh(image)
        return image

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
