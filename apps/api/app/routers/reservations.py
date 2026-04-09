from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.reservations import ReservationResponse, ReservationUpdate
from app.services.reservation_service import ReservationService

router = APIRouter(prefix="/api/v1/reservations", tags=["reservations"])


def _to_schema(reservation) -> ReservationResponse:
    return ReservationResponse(
        id=str(reservation.id),
        item_id=str(reservation.item_id),
        quantity=float(reservation.quantity),
        target_type=reservation.target_type,
        target_label=reservation.target_label,
        note=reservation.note,
        status=reservation.status,
    )


@router.patch("/{reservation_id}", response_model=ReservationResponse)
def update_reservation(
    reservation_id: str,
    payload: ReservationUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    reservation = ReservationService(db).update_reservation(reservation_id, user, **payload.model_dump(exclude_unset=True))
    return _to_schema(reservation)


@router.post("/{reservation_id}/release", response_model=ReservationResponse)
def release_reservation(reservation_id: str, db: Session = Depends(get_db), user=Depends(require_role("EDITOR"))):
    return _to_schema(ReservationService(db).release_reservation(reservation_id, actor_user=user))


@router.post("/{reservation_id}/cancel", response_model=ReservationResponse)
def cancel_reservation(reservation_id: str, db: Session = Depends(get_db), user=Depends(require_role("EDITOR"))):
    return _to_schema(ReservationService(db).cancel_reservation(reservation_id, actor_user=user))
