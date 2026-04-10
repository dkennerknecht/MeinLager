from __future__ import annotations

from datetime import UTC, datetime
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.audit import AuditLog
from app.models.item import Item
from app.models.media import ItemImage
from app.models.reservation import Reservation
from app.models.stock import StockMovement, StockMovementType
from app.models.user import User


class ItemHistoryService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_history(self, item_id: str) -> list[dict]:
        item = self.db.get(Item, item_id)
        if not item:
            return []

        reservations = list(
            self.db.scalars(select(Reservation).where(Reservation.item_id == item_id).order_by(Reservation.created_at.desc())).all()
        )
        reservation_ids = [str(reservation.id) for reservation in reservations]
        movements = list(
            self.db.scalars(select(StockMovement).where(StockMovement.item_id == item_id).order_by(StockMovement.created_at.desc())).all()
        )
        images = list(
            self.db.scalars(select(ItemImage).where(ItemImage.item_id == item_id).order_by(ItemImage.created_at.desc())).all()
        )
        item_logs = list(
            self.db.scalars(
                select(AuditLog).where(
                    AuditLog.entity_type == "item",
                    AuditLog.entity_id == item_id,
                    AuditLog.action.in_(["ITEM_CREATED", "ITEM_UPDATED", "IMAGE_REORDERED", "AI_COUNT_APPLIED"]),
                )
            ).all()
        )
        reservation_logs = (
            list(
                self.db.scalars(
                    select(AuditLog).where(
                        AuditLog.entity_type == "reservation",
                        AuditLog.entity_id.in_(reservation_ids),
                        AuditLog.action.in_(["RESERVATION_UPDATED", "RESERVATION_RELEASED", "RESERVATION_CANCELLED"]),
                    )
                ).all()
            )
            if reservation_ids
            else []
        )

        actor_ids = {
            actor_id
            for actor_id in [
                *[movement.created_by_user_id for movement in movements],
                *[image.created_by_user_id for image in images],
                *[reservation.created_by_user_id for reservation in reservations],
                *[log.actor_user_id for log in item_logs],
                *[log.actor_user_id for log in reservation_logs],
            ]
            if actor_id
        }
        actor_labels = (
            {
                str(user.id): user.email
                for user in self.db.scalars(select(User).where(User.id.in_(actor_ids))).all()
            }
            if actor_ids
            else {}
        )

        entries = [
            *[self._movement_to_entry(movement, item.unit, actor_labels) for movement in movements],
            *[self._image_to_entry(image, actor_labels) for image in images],
            *[self._reservation_to_entry(reservation, item.unit, actor_labels) for reservation in reservations],
            *[self._audit_to_entry(log, actor_labels) for log in item_logs],
            *[self._audit_to_entry(log, actor_labels) for log in reservation_logs],
        ]
        if not any(entry["entry_type"] == "ITEM_CREATED" for entry in entries):
            entries.append(self._item_created_fallback_entry(item))
        if item.updated_at and item.created_at and item.updated_at > item.created_at and not any(entry["entry_type"] == "ITEM_UPDATED" for entry in entries):
            entries.append(self._item_updated_fallback_entry(item))
        return sorted(entries, key=lambda entry: (entry["occurred_at"], entry["id"]), reverse=True)

    def _movement_to_entry(self, movement: StockMovement, unit: str, actor_labels: dict[str, str]) -> dict:
        occurred_at = movement.created_at if movement.created_at else datetime.now(UTC)
        if movement.reason == "INVENTORY_FINALIZE":
            title = "Inventurkorrektur"
        elif movement.reason == "AI_COUNT_APPLY":
            title = "KI-Zählung übernommen"
        elif movement.movement_type == StockMovementType.IN:
            title = "Bestand eingebucht"
        elif movement.movement_type == StockMovementType.OUT:
            title = "Bestand entnommen"
        else:
            title = "Bestand korrigiert"

        quantity = self._format_quantity(movement.quantity)
        reason_label = self._movement_reason_label(movement.reason)
        description_parts = [f"{quantity} {unit}", reason_label]
        if movement.note:
            description_parts.append(movement.note)
        return {
            "id": f"movement:{movement.id}",
            "entry_type": "INVENTORY_CORRECTION" if movement.reason == "INVENTORY_FINALIZE" else f"STOCK_{movement.movement_type.value}",
            "occurred_at": occurred_at,
            "actor_user_id": str(movement.created_by_user_id) if movement.created_by_user_id else None,
            "actor_label": actor_labels.get(str(movement.created_by_user_id)) if movement.created_by_user_id else "System",
            "title": title,
            "description": " · ".join(description_parts),
            "changes": [],
            "meta": {
                "movement_type": movement.movement_type.value,
                "reason": movement.reason,
                "quantity": float(movement.quantity),
            },
        }

    def _image_to_entry(self, image: ItemImage, actor_labels: dict[str, str]) -> dict:
        occurred_at = image.created_at if image.created_at else datetime.now(UTC)
        actor_id = str(image.created_by_user_id) if image.created_by_user_id else None
        return {
            "id": f"image:{image.id}",
            "entry_type": "IMAGE_ADDED",
            "occurred_at": occurred_at,
            "actor_user_id": actor_id,
            "actor_label": actor_labels.get(actor_id) if actor_id else "System",
            "title": "Bild hochgeladen",
            "description": image.original_name,
            "changes": [],
            "meta": {"image_id": str(image.id), "file_name": image.original_name},
        }

    def _reservation_to_entry(self, reservation: Reservation, unit: str, actor_labels: dict[str, str]) -> dict:
        occurred_at = reservation.created_at if reservation.created_at else datetime.now(UTC)
        actor_id = str(reservation.created_by_user_id) if reservation.created_by_user_id else None
        description_parts = [f"{self._format_quantity(reservation.quantity)} {unit}", reservation.target_label]
        if reservation.note:
            description_parts.append(reservation.note)
        return {
            "id": f"reservation-created:{reservation.id}",
            "entry_type": "RESERVATION_CREATED",
            "occurred_at": occurred_at,
            "actor_user_id": actor_id,
            "actor_label": actor_labels.get(actor_id) if actor_id else "System",
            "title": "Reservierung erstellt",
            "description": " · ".join(description_parts),
            "changes": [],
            "meta": {"reservation_id": str(reservation.id), "status": reservation.status.value},
        }

    def _audit_to_entry(self, audit_log: AuditLog, actor_labels: dict[str, str]) -> dict:
        payload = audit_log.payload_json or {}
        actor_id = str(audit_log.actor_user_id) if audit_log.actor_user_id else None
        return {
            "id": f"audit:{audit_log.id}",
            "entry_type": audit_log.action,
            "occurred_at": audit_log.created_at if audit_log.created_at else datetime.now(UTC),
            "actor_user_id": actor_id,
            "actor_label": actor_labels.get(actor_id) if actor_id else "System",
            "title": payload.get("title") or audit_log.action,
            "description": payload.get("description"),
            "changes": payload.get("changes") or [],
            "meta": payload.get("meta"),
        }

    def _item_created_fallback_entry(self, item: Item) -> dict:
        occurred_at = item.created_at if item.created_at else datetime.now(UTC)
        return {
            "id": f"item-created:{item.id}",
            "entry_type": "ITEM_CREATED",
            "occurred_at": occurred_at,
            "actor_user_id": None,
            "actor_label": "System",
            "title": "Artikel erstellt",
            "description": item.name,
            "changes": [],
            "meta": {"fallback": True},
        }

    def _item_updated_fallback_entry(self, item: Item) -> dict:
        occurred_at = item.updated_at if item.updated_at else datetime.now(UTC)
        return {
            "id": f"item-updated:{item.id}",
            "entry_type": "ITEM_UPDATED",
            "occurred_at": occurred_at,
            "actor_user_id": None,
            "actor_label": "System",
            "title": "Artikel bearbeitet",
            "description": None,
            "changes": [],
            "meta": {"fallback": True},
        }

    def _format_quantity(self, quantity: Decimal | float) -> str:
        return f"{float(quantity):g}"

    def _movement_reason_label(self, reason: str) -> str:
        mapping = {
            "INITIAL_STOCK": "Initialbestand",
            "MANUAL": "Manuelle Buchung",
            "INVENTORY_FINALIZE": "Inventurabschluss",
            "AI_COUNT_APPLY": "KI-Zählung übernommen",
            "DELIVERY": "Lieferung",
        }
        return mapping.get(reason, reason)
