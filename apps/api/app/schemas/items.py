from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

from app.schemas.reservations import ReservationResponse
from app.schemas.storage import StorageAssignmentResponse
from app.schemas.technical_fields import TechnicalFieldValueResponse


ItemQuickFilter = Literal["low-stock", "missing-attributes", "reserved", "incoming"]


class ItemCreate(BaseModel):
    name: str
    article_number: str | None = Field(default=None, max_length=120)
    manufacturer: str | None = None
    description: str | None = None
    category_id: str | None = None
    item_type_id: str | None = None
    unit: str = "pcs"
    minimum_stock: float | None = None
    initial_stock: float | None = None
    location_id: str | None = None
    shelf_id: str | None = None
    drawer_id: str | None = None
    bin_id: str | None = None


class ItemUpdate(BaseModel):
    name: str | None = None
    article_number: str | None = Field(default=None, max_length=120)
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


class ItemBulkUpdate(BaseModel):
    item_ids: list[str]
    manufacturer: str | None = None
    category_id: str | None = None
    item_type_id: str | None = None
    unit: str | None = None
    minimum_stock: float | None = None


class ItemBulkDelete(BaseModel):
    item_ids: list[str]


class ItemImageResponse(BaseModel):
    id: str
    original_name: str
    mime_type: str
    relative_path: str
    position: int
    display_url: str | None = None


class ItemImageOrderUpdate(BaseModel):
    image_ids: list[str]


class ItemHistoryChangeResponse(BaseModel):
    field: str
    label: str
    before: str | None = None
    after: str | None = None


class ItemHistoryEntryResponse(BaseModel):
    id: str
    entry_type: str
    occurred_at: datetime
    actor_user_id: str | None = None
    actor_label: str | None = None
    title: str
    description: str | None = None
    changes: list[ItemHistoryChangeResponse] = []
    meta: dict | None = None


class ItemAiCountApplyResponse(BaseModel):
    run_id: str
    item_id: str
    target_stock: float
    previous_stock: float
    delta: float
    applied: bool
    movement_id: str | None = None
    movement_type: str | None = None
    reason: str | None = None
    message: str | None = None


class ItemListItem(BaseModel):
    id: str
    name: str
    article_number: str | None = None
    manufacturer: str | None = None
    description: str | None = None
    title_image_url: str | None = None
    status: str
    unit: str
    minimum_stock: float | None = None
    category_id: str | None = None
    item_type_id: str | None = None
    current_stock: float
    reserved_stock: float
    available_stock: float
    storage: StorageAssignmentResponse | None = None
    missing_required_attributes: list[str] = []


class ItemPage(BaseModel):
    items: list[ItemListItem]
    total: int
    limit: int
    offset: int


class ItemStockByUnit(BaseModel):
    unit: str
    current_stock: float
    reserved_stock: float


class ItemDashboardSummary(BaseModel):
    item_count: int
    low_stock_count: int
    missing_attributes_count: int
    stock_by_unit: list[ItemStockByUnit]
    recent_items: list[ItemListItem]


class ItemDetailResponse(ItemListItem):
    reservations: list[ReservationResponse] = []
    attribute_values: list[TechnicalFieldValueResponse] = []
    images: list[ItemImageResponse] = []
