from decimal import Decimal

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.reservation import Reservation, ReservationStatus, ReservationTargetType
from app.models.user import User
from app.repositories.reservation_repository import ReservationRepository
from app.services.stock_service import StockService


class ReservationService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = ReservationRepository(db)
        self.stock_service = StockService(db)

    def list_for_item(self, item_id: str) -> list[Reservation]:
        return self.repo.list_for_item(item_id)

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
        qty = Decimal(str(quantity))
        if qty <= 0:
            raise api_error(400, "RESERVATION_INVALID_QUANTITY", "Reservation quantity must be positive.")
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
        self.db.commit()
        self.db.refresh(reservation)
        return reservation

    def update_reservation(self, reservation_id: str, actor_user: User, **changes) -> Reservation:
        reservation = self.repo.get(reservation_id)
        if not reservation:
            raise api_error(404, "RESERVATION_NOT_FOUND", "Reservation not found.")
        force = changes.pop("force", False)
        if "quantity" in changes and changes["quantity"] is not None:
            qty = Decimal(str(changes["quantity"]))
            if qty <= 0:
                raise api_error(400, "RESERVATION_INVALID_QUANTITY", "Reservation quantity must be positive.")
            delta = qty - Decimal(reservation.quantity)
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
        self.db.commit()
        self.db.refresh(reservation)
        return reservation

    def release_reservation(self, reservation_id: str) -> Reservation:
        reservation = self.repo.get(reservation_id)
        if not reservation:
            raise api_error(404, "RESERVATION_NOT_FOUND", "Reservation not found.")
        reservation.status = ReservationStatus.RELEASED
        self.db.commit()
        self.db.refresh(reservation)
        return reservation

    def cancel_reservation(self, reservation_id: str) -> Reservation:
        reservation = self.repo.get(reservation_id)
        if not reservation:
            raise api_error(404, "RESERVATION_NOT_FOUND", "Reservation not found.")
        reservation.status = ReservationStatus.CANCELLED
        self.db.commit()
        self.db.refresh(reservation)
        return reservation
