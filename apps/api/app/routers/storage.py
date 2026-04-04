from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.storage import (
    StorageBinCreate,
    StorageDrawerCreate,
    StorageLocationCreate,
    StorageNodeResponse,
    StorageOverviewResponse,
    StorageShelfCreate,
)
from app.services.storage_service import StorageService

router = APIRouter(prefix="/api/v1", tags=["storage"])


@router.get("/storage-overview", response_model=StorageOverviewResponse)
def storage_overview(db: Session = Depends(get_db), _=Depends(require_role("READ"))):
    return StorageOverviewResponse(**StorageService(db).get_overview())


@router.get("/storage/shelves/{shelf_id}", response_model=StorageNodeResponse)
def shelf_detail(shelf_id: str, db: Session = Depends(get_db), _=Depends(require_role("READ"))):
    return StorageNodeResponse(**StorageService(db).get_shelf_contents(shelf_id))


@router.get("/storage/drawers/{drawer_id}", response_model=StorageNodeResponse)
def drawer_detail(drawer_id: str, db: Session = Depends(get_db), _=Depends(require_role("READ"))):
    return StorageNodeResponse(**StorageService(db).get_drawer_contents(drawer_id))


@router.post("/admin/storage/locations")
def create_location(payload: StorageLocationCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    location = StorageService(db).create_location(payload.name, payload.code)
    return {"id": str(location.id), "name": location.name, "code": location.code}


@router.post("/admin/storage/shelves")
def create_shelf(payload: StorageShelfCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    shelf = StorageService(db).create_shelf(payload.location_id, payload.code, payload.level_code, payload.row_code)
    return {"id": str(shelf.id), "code": shelf.code, "level_code": shelf.level_code, "row_code": shelf.row_code}


@router.post("/admin/storage/drawers")
def create_drawer(payload: StorageDrawerCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    drawer = StorageService(db).create_drawer(payload.shelf_id, payload.code, payload.label)
    return {"id": str(drawer.id), "code": drawer.code, "label": drawer.label}


@router.post("/admin/storage/bins")
def create_bin(payload: StorageBinCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    bin_entry = StorageService(db).create_bin(payload.code, payload.shelf_id, payload.drawer_id, payload.label)
    return {"id": str(bin_entry.id), "code": bin_entry.code, "label": bin_entry.label}
