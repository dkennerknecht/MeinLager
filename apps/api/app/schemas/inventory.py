from pydantic import BaseModel


class InventorySessionCreate(BaseModel):
    name: str
    scope_type: str | None = None
    scope_ref_id: str | None = None


class InventorySessionRowCreate(BaseModel):
    item_id: str
    note: str | None = None


class InventorySessionRowUpdate(BaseModel):
    counted_stock: float | None = None
    note: str | None = None
    status: str | None = None


class InventorySessionRowResponse(BaseModel):
    id: str
    item_id: str
    item_name: str
    expected_stock: float | None = None
    counted_stock: float | None = None
    delta: float | None = None
    note: str | None = None
    status: str


class InventorySessionResponse(BaseModel):
    id: str
    name: str
    status: str
    scope_type: str | None = None
    scope_ref_id: str | None = None
    rows: list[InventorySessionRowResponse] = []


class InventoryFinalizeResponse(BaseModel):
    session_id: str
    status: str
    generated_movements: int
