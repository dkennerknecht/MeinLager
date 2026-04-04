from pydantic import BaseModel


class StockMovementCreate(BaseModel):
    quantity: float
    movement_type: str
    reason: str
    note: str | None = None


class StockMovementResponse(BaseModel):
    id: str
    item_id: str
    quantity: float
    movement_type: str
    reason: str
    note: str | None = None
