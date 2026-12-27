from pydantic import BaseModel


class StorageLayoutBlock(BaseModel):
    rows: int
    columns: int
    position: int


class StorageBinRef(BaseModel):
    id: str
    code: str | None = None


class StorageRef(BaseModel):
    id: str
    code: str | None = None
    name: str | None = None
    label: str | None = None
    item_count: int | None = None
    bin_count: int | None = None
    occupied_bin_count: int | None = None
    is_empty: bool | None = None
    occupancy_state: str | None = None
    bins: list[StorageBinRef] = []


class StorageAssignmentResponse(BaseModel):
    location: StorageRef | None = None
    shelf: StorageRef | None = None
    drawer: StorageRef | None = None
    bin: StorageRef | None = None


class StorageLocationCreate(BaseModel):
    name: str
    code: str | None = None


class StorageShelfCreate(BaseModel):
    location_id: str
    code: str
    label: str | None = None
    layout_blocks: list[StorageLayoutBlock] | None = None


class StorageDrawerCreate(BaseModel):
    shelf_id: str
    code: str


class StorageDrawerBulkCreate(BaseModel):
    shelf_id: str
    code_range: str


class StorageBinCreate(BaseModel):
    shelf_id: str | None = None
    drawer_id: str | None = None
    code: str


class StorageLocationUpdate(BaseModel):
    name: str
    code: str | None = None


class StorageShelfUpdate(BaseModel):
    code: str
    label: str | None = None
    layout_blocks: list[StorageLayoutBlock] | None = None


class StorageDrawerUpdate(BaseModel):
    code: str


class StorageBinUpdate(BaseModel):
    code: str


class StorageBinCountAdjust(BaseModel):
    target_count: int
    code_prefix: str | None = ""
    expected_count: int | None = None


class StorageContentItem(BaseModel):
    item_id: str
    item_name: str
    manufacturer: str | None = None
    title_image_url: str | None = None
    location_id: str | None = None
    location_name: str | None = None
    location_code: str | None = None
    shelf_id: str | None = None
    shelf_code: str | None = None
    shelf_label: str | None = None
    drawer_id: str | None = None
    drawer_code: str | None = None
    bin_id: str | None = None
    bin_code: str | None = None
    storage_path: str | None = None


class StorageNodeResponse(BaseModel):
    id: str
    code: str | None = None
    label: str | None = None
    layout_blocks: list[StorageLayoutBlock] = []
    drawers: list[StorageRef] = []
    bins: list[StorageBinRef] = []
    items: list[StorageContentItem] = []


class StorageDrawerDetailResponse(StorageNodeResponse):
    bin_count: int


class StorageLocationDetailShelf(BaseModel):
    id: str
    code: str | None = None
    label: str | None = None
    layout_blocks: list[StorageLayoutBlock] = []
    drawers: list[StorageRef] = []
    bins: list[StorageBinRef] = []


class StorageLocationDetailResponse(BaseModel):
    id: str
    name: str
    code: str | None = None
    shelves: list[StorageLocationDetailShelf] = []
    items: list[StorageContentItem] = []


class StorageOverviewLocation(BaseModel):
    id: str
    name: str
    code: str | None = None
    shelves: list[StorageNodeResponse] = []


class StorageOverviewResponse(BaseModel):
    locations: list[StorageOverviewLocation]


class AdminStorageBinResponse(BaseModel):
    id: str
    code: str


class AdminStorageDrawerResponse(BaseModel):
    id: str
    code: str
    bins: list[AdminStorageBinResponse] = []


class AdminStorageShelfResponse(BaseModel):
    id: str
    code: str
    label: str | None = None
    layout_blocks: list[StorageLayoutBlock] = []
    drawers: list[AdminStorageDrawerResponse] = []
    bins: list[AdminStorageBinResponse] = []


class AdminStorageLocationResponse(BaseModel):
    id: str
    name: str
    code: str | None = None
    shelves: list[AdminStorageShelfResponse] = []


class AdminStorageOverviewResponse(BaseModel):
    locations: list[AdminStorageLocationResponse]
