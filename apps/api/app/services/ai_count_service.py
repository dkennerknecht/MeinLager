from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import api_error
from app.integrations.openai import OpenAIImageCounter
from app.models.ai import AiCountRun, AiCountRunStatus
from app.models.user import User
from app.services.file_service import ALLOWED_IMAGE_TYPES, FileService


class AiCountService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.provider = OpenAIImageCounter()

    async def count_from_image(self, upload: UploadFile, actor_user: User | None = None, item_id: str | None = None, inventory_row_id: str | None = None) -> AiCountRun:
        content = await upload.read()
        if upload.content_type not in ALLOWED_IMAGE_TYPES:
            raise api_error(400, "AI_VALIDATION_FAILED", "Unsupported image MIME type.")
        if len(content) > settings.max_upload_size_mb * 1024 * 1024:
            raise api_error(413, "FILE_TOO_LARGE", "Uploaded file exceeds configured size limit.")
        if not settings.openai_api_key:
            raise api_error(503, "AI_FEATURE_UNAVAILABLE", "AI count is unavailable because OPENAI_API_KEY is missing.")
        storage = FileService(db=self.db).storage
        _, relative_path = storage.save_bytes("ai", upload.filename or "count.bin", content)
        run = AiCountRun(
            item_id=item_id,
            inventory_session_row_id=inventory_row_id,
            source_image_path=relative_path,
            status=AiCountRunStatus.CREATED,
            created_by_user_id=actor_user.id if actor_user else None,
        )
        self.db.add(run)
        self.db.flush()
        try:
            result = self.provider.count_image(content, upload.content_type or "application/octet-stream")
            run.result_count = result["result_count"]
            run.confidence = result["confidence"]
            run.grouped_result_json = result["grouped_result_json"]
            run.notes = result["notes"]
            run.raw_provider_response_json = result["raw_provider_response_json"]
            run.status = AiCountRunStatus.COMPLETED
        except Exception as exc:  # pragma: no cover
            run.status = AiCountRunStatus.FAILED
            run.notes = str(exc)
        self.db.commit()
        self.db.refresh(run)
        return run
