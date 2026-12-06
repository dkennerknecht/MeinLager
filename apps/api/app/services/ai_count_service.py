from decimal import Decimal

from fastapi import HTTPException
from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.errors import api_error
from app.integrations.count_ml_counter import CountMLImageCounter
from app.integrations.opencv_counter import OpenCVImageCounter
from app.integrations.openai import COUNT_METHOD, OpenAIImageCounter
from app.models.ai import AiCountRun, AiCountRunStatus
from app.models.inventory import InventorySessionRow
from app.models.user import User
from app.services.audit_service import AuditService
from app.services.file_service import ALLOWED_IMAGE_TYPES, FileService
from app.services.inventory_service import InventoryService
from app.services.item_service import ItemService
from app.services.stock_service import StockService


class AiCountService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.item_service = ItemService(db)
        self.stock_service = StockService(db)
        self.inventory_service = InventoryService(db)
        self.audit_service = AuditService(db)

    def count_from_image(
        self,
        upload: UploadFile,
        actor_user: User | None = None,
        item_id: str | None = None,
        inventory_row_id: str | None = None,
        provider_override: str | None = None,
    ) -> AiCountRun:
        limit = settings.max_upload_size_mb * 1024 * 1024
        content = upload.file.read(limit + 1)
        name = (provider_override or settings.ai_count_provider).strip().lower()
        if name != "openai" and upload.content_type not in ALLOWED_IMAGE_TYPES:
            raise api_error(400, "AI_VALIDATION_FAILED", "Unsupported image MIME type.")
        if len(content) > limit:
            raise api_error(413, "FILE_TOO_LARGE", "Uploaded file exceeds configured size limit.")
        if item_id is not None:
            item = self.item_service.get_item(item_id)
        elif inventory_row_id is not None:
            row = self.db.get(InventorySessionRow, inventory_row_id)
            if row is None:
                raise api_error(404, "INVENTORY_ROW_NOT_FOUND", "Inventory row not found.")
            item = row.item
        else:
            item = None
        item_name = item.name if item else None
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
        self.db.commit()
        try:
            provider = self._build_provider(provider_override)
            mime_type = upload.content_type or "application/octet-stream"
            result = (
                provider.count_image(content, mime_type, item_name=item_name)
                if isinstance(provider, OpenAIImageCounter) else provider.count_image(content, mime_type)
            )
            run.result_count = result["result_count"]
            run.confidence = result["confidence"]
            run.grouped_result_json = result["grouped_result_json"]
            run.notes = result["notes"]
            run.raw_provider_response_json = result["raw_provider_response_json"]
            run.status = AiCountRunStatus.COMPLETED
        except HTTPException:
            run.status = AiCountRunStatus.FAILED
            self.db.commit()
            self.db.refresh(run)
            raise
        except Exception as exc:  # pragma: no cover
            run.status = AiCountRunStatus.FAILED
            run.notes = type(exc).__name__
            self.db.commit()
            self.db.refresh(run)
            self._raise_provider_error(exc)
        self.db.commit()
        self.db.refresh(run)
        return run

    def apply_item_count_run(self, item_id: str, run_id: str, actor_user: User, checked_count: int | None = None) -> dict:
        item = self.item_service.get_item(item_id)
        run = self._get_run(run_id)
        if str(run.item_id) != item_id:
            raise api_error(400, "AI_COUNT_RUN_ITEM_MISMATCH", "AI count run does not belong to this item.")
        self._assert_run_ready_for_apply(run, checked_count)

        target_stock = Decimal(str(run.result_count))
        self.stock_service.lock_items([item_id])
        previous_stock = self.stock_service.get_current_stock(item_id)
        delta = target_stock - previous_stock
        movement = None

        if delta != 0:
            movement = self.stock_service.create_movement(
                item_id=item_id,
                quantity=delta,
                movement_type="CORRECTION",
                reason="AI_COUNT_APPLY",
                note=f"KI-Zählung übernommen (Run {run_id})",
                actor_user=actor_user,
                commit=False,
            )

        self.audit_service.log_event(
            entity_type="item",
            entity_id=item_id,
            action="AI_COUNT_APPLIED",
            actor_user_id=actor_user.id,
            title="KI-Zählung übernommen",
            description=f"Soll-Bestand auf {float(target_stock):g} {item.unit} gesetzt.",
            changes=[
                {
                    "field": "current_stock",
                    "label": "Bestand",
                    "before": f"{float(previous_stock):g}",
                    "after": f"{float(target_stock):g}",
                }
            ],
            meta={
                "run_id": run_id,
                "target_stock": float(target_stock),
                "previous_stock": float(previous_stock),
                "delta": float(delta),
                "movement_id": str(movement.id) if movement else None,
            },
        )

        self.db.commit()
        return {
            "run_id": run_id,
            "item_id": item_id,
            "target_stock": float(target_stock),
            "previous_stock": float(previous_stock),
            "delta": float(delta),
            "applied": bool(delta != 0),
            "movement_id": str(movement.id) if movement else None,
            "movement_type": "CORRECTION" if movement else None,
            "reason": "AI_COUNT_APPLY" if movement else None,
            "message": "No stock change needed." if delta == 0 else "Stock corrected from AI count.",
        }

    def apply_inventory_row_count_run(self, row_id: str, run_id: str, actor_user: User, checked_count: int | None = None):
        row = self.inventory_service.get_editable_row(row_id)

        run = self._get_run(run_id)
        if str(run.inventory_session_row_id) != row_id:
            raise api_error(400, "AI_COUNT_RUN_ROW_MISMATCH", "AI count run does not belong to this inventory row.")
        self._assert_run_ready_for_apply(run, checked_count)

        next_counted_stock = Decimal(str(run.result_count))
        previous_counted_stock = row.counted_stock
        previous_status = row.status.value

        self.inventory_service.set_counted_stock(row, next_counted_stock)

        self.audit_service.log_event(
            entity_type="inventory_row",
            entity_id=row_id,
            action="AI_COUNT_APPLIED",
            actor_user_id=actor_user.id,
            title="KI-Zählung für Inventur übernommen",
            description=f"Zeile auf {float(next_counted_stock):g} gesetzt.",
            changes=[
                {
                    "field": "counted_stock",
                    "label": "Gezählter Bestand",
                    "before": f"{float(previous_counted_stock):g}" if previous_counted_stock is not None else None,
                    "after": f"{float(next_counted_stock):g}",
                },
                {
                    "field": "status",
                    "label": "Status",
                    "before": previous_status,
                    "after": row.status.value,
                },
            ],
            meta={
                "run_id": run_id,
                "row_id": row_id,
                "item_id": str(row.item_id),
                "result_count": int(run.result_count) if run.result_count is not None else None,
            },
        )

        self.db.commit()
        self.db.refresh(row)
        return row

    def _get_run(self, run_id: str) -> AiCountRun:
        run = self.db.get(AiCountRun, run_id)
        if not run:
            raise api_error(404, "AI_COUNT_RUN_NOT_FOUND", "AI count run not found.")
        return run

    def _assert_run_ready_for_apply(self, run: AiCountRun, checked_count: int | None) -> None:
        if run.status != AiCountRunStatus.COMPLETED:
            raise api_error(409, "AI_COUNT_RUN_NOT_COMPLETED", "AI count run is not completed.")
        if run.result_count is None:
            raise api_error(409, "AI_COUNT_RESULT_MISSING", "AI count run has no result count.")
        if not self._can_apply(run):
            raise api_error(409, "AI_COUNT_EXPERIMENTAL", "Dieser alte oder experimentelle Zählwert kann nicht gebucht werden.")
        if checked_count != run.result_count:
            raise api_error(409, "AI_COUNT_CONFIRMATION_MISMATCH", "Bitte bestätige die am Foto geprüfte Anzahl.")

    @staticmethod
    def _can_apply(run: AiCountRun) -> bool:
        grouped = run.grouped_result_json or {}
        return (
            run.status == AiCountRunStatus.COMPLETED and run.result_count is not None
            and grouped.get("provider") == "openai" and grouped.get("method") == COUNT_METHOD
        )

    def _raise_provider_error(self, exc: Exception) -> None:
        message = str(exc).lower()
        if "openai_api_key missing" in message:
            raise api_error(503, "AI_FEATURE_UNAVAILABLE", "AI count is unavailable because OPENAI_API_KEY is missing.")
        if "count_ml_model_not_found" in message:
            raise api_error(503, "AI_FEATURE_UNAVAILABLE", "AI count model is unavailable. Train or configure COUNT_ML_MODEL_PATH.")
        if "count_ml_model_invalid" in message:
            raise api_error(503, "AI_FEATURE_UNAVAILABLE", "AI count model artifact is invalid. Retrain the model and try again.")
        if "unable to decode image" in message:
            raise api_error(400, "AI_VALIDATION_FAILED", "Image cannot be decoded.")
        if "insufficient_quota" in message:
            raise api_error(
                402,
                "AI_QUOTA_EXCEEDED",
                (
                    "OpenAI-Kontingent ist aufgebraucht. Bitte Credits/Billing im OpenAI-Account aktivieren "
                    "oder das Projekt-Limit erhöhen und danach erneut versuchen."
                ),
            )
        raise api_error(502, "AI_PROVIDER_ERROR", "KI-Zählung fehlgeschlagen. Bitte später erneut versuchen.")

    def _build_provider(self, provider_override: str | None = None):
        provider_name = (provider_override or settings.ai_count_provider).strip().lower()
        if provider_name == "openai":
            return OpenAIImageCounter()
        if provider_name == "opencv":
            return OpenCVImageCounter()
        if provider_name == "count_ml":
            return CountMLImageCounter()
        raise api_error(
            503,
            "AI_FEATURE_UNAVAILABLE",
            f"AI count provider '{provider_name}' is not supported.",
        )

    @staticmethod
    def serialize_run(run: AiCountRun) -> dict:
        grouped = run.grouped_result_json if isinstance(run.grouped_result_json, dict) else {}
        meta = grouped.get("meta") if isinstance(grouped.get("meta"), dict) else None
        return {
            "id": str(run.id),
            "status": str(run.status),
            "result_count": run.result_count,
            "confidence": run.confidence,
            "provider": grouped.get("provider"),
            "model_version": grouped.get("model_version"),
            "trained_at": grouped.get("trained_at"),
            "meta": meta,
            "can_apply": AiCountService._can_apply(run),
        }
