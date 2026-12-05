from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.reservation import Reservation, ReservationStatus, ReservationTargetType
from app.models.user import User
from app.repositories.reservation_repository import ReservationRepository
from app.services.audit_service import AuditService
from app.services.quantities import ledger_quantity
from app.services.stock_service import StockService


class ReservationService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = ReservationRepository(db)
        self.stock_service = StockService(db)

    def list_for_item(self, item_id: str) -> list[Reservation]:
        return self.repo.list_for_item(item_id)

    def suggest_target_labels(self, query: str, limit: int = 8) -> list[str]:
        normalized = query.strip()
        if not normalized:
            return []
        stmt = (
            select(Reservation.target_label)
            .where(
                Reservation.status == ReservationStatus.ACTIVE,
                Reservation.target_label.is_not(None),
                Reservation.target_label.ilike(f"{normalized}%"),
            )
            .distinct()
            .order_by(Reservation.target_label)
            .limit(limit)
        )
        return [label for label in self.db.scalars(stmt).all() if label]

    def get_reserved_stock(self, item_id: str) -> Decimal:
        total = self.db.scalar(
            select(func.coalesce(func.sum(Reservation.quantity), 0)).where(
                Reservation.item_id == item_id, Reservation.status == ReservationStatus.ACTIVE
            )
        )
        return Decimal(total or 0)

    def get_available_stock(self, item_id: str) -> Decimal:
        return self.stock_service.get_current_stock(item_id) - self.get_reserved_stock(item_id)

    def create_reservation(
        self,
        item_id: str,
        quantity: float,
        target_type: str | None,
        target_label: str,
        note: str | None,
        actor_user: User,
        force: bool = False,
    ) -> Reservation:
        qty = ledger_quantity(quantity, "RESERVATION_INVALID_QUANTITY")
        if qty <= 0:
            raise api_error(400, "RESERVATION_INVALID_QUANTITY", "Reservation quantity must be positive.")
        self.stock_service.lock_items([item_id])
        if not force and self.get_available_stock(item_id) - qty < 0:
            raise api_error(409, "RESERVATION_INSUFFICIENT_AVAILABLE", "Reservation exceeds available stock.")
        reservation = Reservation(
            item_id=item_id,
            quantity=qty,
            target_type=ReservationTargetType(target_type) if target_type else None,
            target_label=target_label,
            note=note,
            status=ReservationStatus.ACTIVE,
            created_by_user_id=actor_user.id,
        )
        self.db.add(reservation)
        self.db.flush()
        AuditService(self.db).log_event(
            entity_type="reservation",
            entity_id=str(reservation.id),
            action="RESERVATION_CREATED",
            actor_user_id=actor_user.id,
            title="Reservierung erstellt",
            description=f"{float(qty):g} · {target_label}",
            meta={"item_id": item_id},
        )
        self.db.commit()
        self.db.refresh(reservation)
        return reservation

    def update_reservation(self, reservation_id: str, actor_user: User, **changes) -> Reservation:
        reservation = self._get_for_write(reservation_id)
        before_state = {
            "quantity": f"{float(reservation.quantity):g}",
            "target_type": reservation.target_type.value if reservation.target_type else None,
            "target_label": reservation.target_label,
            "note": reservation.note,
        }
        force = changes.pop("force", False)
        if "quantity" in changes and changes["quantity"] is not None:
            qty = ledger_quantity(changes["quantity"], "RESERVATION_INVALID_QUANTITY")
            if qty <= 0:
                raise api_error(400, "RESERVATION_INVALID_QUANTITY", "Reservation quantity must be positive.")
            effective_available = self.get_available_stock(reservation.item_id) + Decimal(reservation.quantity)
            if reservation.status == ReservationStatus.ACTIVE and not force and effective_available - qty < 0:
                raise api_error(409, "RESERVATION_INSUFFICIENT_AVAILABLE", "Reservation exceeds available stock.")
            reservation.quantity = qty
        if "target_type" in changes and changes["target_type"] is not None:
            reservation.target_type = ReservationTargetType(changes["target_type"])
        if "target_label" in changes and changes["target_label"] is not None:
            reservation.target_label = changes["target_label"]
        if "note" in changes:
            reservation.note = changes["note"]
        after_state = {
            "quantity": f"{float(reservation.quantity):g}",
            "target_type": reservation.target_type.value if reservation.target_type else None,
            "target_label": reservation.target_label,
            "note": reservation.note,
        }
        history_changes = self._build_history_changes(before_state, after_state)
        if history_changes:
            AuditService(self.db).log_event(
                entity_type="reservation",
                entity_id=str(reservation.id),
                action="RESERVATION_UPDATED",
                actor_user_id=actor_user.id,
                title="Reservierung aktualisiert",
                changes=history_changes,
                meta={"item_id": str(reservation.item_id)},
            )
        self.db.commit()
        self.db.refresh(reservation)
        return reservation

    def release_reservation(self, reservation_id: str, actor_user: User | None = None) -> Reservation:
        reservation = self._get_for_write(reservation_id)
        reservation.status = ReservationStatus.RELEASED
        AuditService(self.db).log_event(
            entity_type="reservation",
            entity_id=str(reservation.id),
            action="RESERVATION_RELEASED",
            actor_user_id=actor_user.id if actor_user else None,
            title="Reservierung freigegeben",
            description=reservation.target_label,
            meta={"item_id": str(reservation.item_id)},
        )
        self.db.commit()
        self.db.refresh(reservation)
        return reservation

    def cancel_reservation(self, reservation_id: str, actor_user: User | None = None) -> Reservation:
        reservation = self._get_for_write(reservation_id)
        reservation.status = ReservationStatus.CANCELLED
        AuditService(self.db).log_event(
            entity_type="reservation",
            entity_id=str(reservation.id),
            action="RESERVATION_CANCELLED",
            actor_user_id=actor_user.id if actor_user else None,
            title="Reservierung storniert",
            description=reservation.target_label,
            meta={"item_id": str(reservation.item_id)},
        )
        self.db.commit()
        self.db.refresh(reservation)
        return reservation

    def _get_for_write(self, reservation_id: str) -> Reservation:
        item_id = self.repo.get_item_id(reservation_id)
        if item_id is not None:
            self.stock_service.lock_items([item_id])
            reservation = self.repo.get(reservation_id)
            if reservation is not None:
                return reservation
        raise api_error(404, "RESERVATION_NOT_FOUND", "Reservation not found.")

    def _build_history_changes(self, before_state: dict[str, str | None], after_state: dict[str, str | None]) -> list[dict]:
        labels = {
            "quantity": "Menge",
            "target_type": "Zieltyp",
            "target_label": "Ziel",
            "note": "Notiz",
        }
        changes: list[dict] = []
        for field, label in labels.items():
            if before_state.get(field) == after_state.get(field):
                continue
            changes.append({"field": field, "label": label, "before": before_state.get(field), "after": after_state.get(field)})
        return changes
