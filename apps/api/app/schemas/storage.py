from pydantic import BaseModel


class StorageRef(BaseModel):
    id: str
    code: str | None = None
    name: str | None = None
    label: str | None = None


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
    level_code: str | None = None
    row_code: str | None = None


class StorageDrawerCreate(BaseModel):
    shelf_id: str
    code: str
    label: str | None = None


class StorageBinCreate(BaseModel):
    shelf_id: str | None = None
    drawer_id: str | None = None
    code: str
    label: str | None = None


class StorageContentItem(BaseModel):
    item_id: str
    item_name: str
    manufacturer: str | None = None


class StorageNodeResponse(BaseModel):
    id: str
    code: str | None = None
    label: str | None = None
    level_code: str | None = None
    row_code: str | None = None
    drawers: list[StorageRef] = []
    items: list[StorageContentItem] = []


class StorageOverviewLocation(BaseModel):
    id: str
    name: str
    code: str | None = None
    shelves: list[StorageNodeResponse] = []


class StorageOverviewResponse(BaseModel):
    locations: list[StorageOverviewLocation]
