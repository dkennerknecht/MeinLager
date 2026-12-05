from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.reservation import Reservation


class ReservationRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def get_item_id(self, reservation_id: str) -> str | None:
        return self.db.scalar(select(Reservation.item_id).where(Reservation.id == reservation_id))

    def get(self, reservation_id: str) -> Reservation | None:
        stmt = select(Reservation).where(Reservation.id == reservation_id).execution_options(populate_existing=True)
        return self.db.scalar(stmt)

    def list_for_item(self, item_id: str) -> list[Reservation]:
        return list(self.db.scalars(select(Reservation).where(Reservation.item_id == item_id)).all())
