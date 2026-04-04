from pydantic import BaseModel


class ReservationCreate(BaseModel):
    quantity: float
    target_type: str | None = None
    target_label: str
    note: str | None = None
    force: bool = False


class ReservationUpdate(BaseModel):
    quantity: float | None = None
    target_type: str | None = None
    target_label: str | None = None
    note: str | None = None
    force: bool = False


class ReservationResponse(BaseModel):
    id: str
    item_id: str
    quantity: float
    target_type: str | None = None
    target_label: str
    note: str | None = None
    status: str
