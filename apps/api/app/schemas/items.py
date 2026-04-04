from pydantic import BaseModel

from app.schemas.reservations import ReservationResponse
from app.schemas.storage import StorageAssignmentResponse
from app.schemas.technical_fields import TechnicalFieldValueResponse


class ItemCreate(BaseModel):
    name: str
    manufacturer: str | None = None
    description: str | None = None
    category_id: str | None = None
    item_type_id: str | None = None
    unit: str = "pcs"
    minimum_stock: float | None = None
    location_id: str | None = None
    shelf_id: str | None = None
    drawer_id: str | None = None
    bin_id: str | None = None


class ItemUpdate(BaseModel):
    name: str | None = None
    manufacturer: str | None = None
    description: str | None = None
    category_id: str | None = None
    item_type_id: str | None = None
    unit: str | None = None
    minimum_stock: float | None = None
    location_id: str | None = None
    shelf_id: str | None = None
    drawer_id: str | None = None
    bin_id: str | None = None


class ItemImageResponse(BaseModel):
    id: str
    original_name: str
    mime_type: str
    relative_path: str


class ItemListItem(BaseModel):
    id: str
    name: str
    manufacturer: str | None = None
    description: str | None = None
    unit: str
    minimum_stock: float | None = None
    category_id: str | None = None
    item_type_id: str | None = None
    current_stock: float
    reserved_stock: float
    available_stock: float


class ItemDetailResponse(ItemListItem):
    storage: StorageAssignmentResponse | None = None
    reservations: list[ReservationResponse] = []
    attribute_values: list[TechnicalFieldValueResponse] = []
    missing_required_attributes: list[str] = []
    images: list[ItemImageResponse] = []
