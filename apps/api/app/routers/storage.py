from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.storage import (
    AdminStorageOverviewResponse,
    StorageBinCountAdjust,
    StorageBinCreate,
    StorageBinUpdate,
    StorageLocationDetailResponse,
    StorageDrawerBulkCreate,
    StorageDrawerCreate,
    StorageDrawerUpdate,
    StorageLocationCreate,
    StorageLocationUpdate,
    StorageNodeResponse,
    StorageOverviewResponse,
    StorageShelfCreate,
    StorageShelfUpdate,
)
from app.services.storage_service import StorageService

router = APIRouter(prefix="/api/v1", tags=["storage"])


@router.get("/storage-overview", response_model=StorageOverviewResponse)
def storage_overview(db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return StorageOverviewResponse(**StorageService(db).get_overview())


@router.get("/storage/locations/{location_id}", response_model=StorageLocationDetailResponse)
def storage_location_detail(location_id: str, db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return StorageLocationDetailResponse(**StorageService(db).get_location_contents(location_id))


@router.get("/storage/shelves/{shelf_id}", response_model=StorageNodeResponse)
def shelf_detail(shelf_id: str, db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return StorageNodeResponse(**StorageService(db).get_shelf_contents(shelf_id))


@router.get("/storage/drawers/{drawer_id}", response_model=StorageNodeResponse)
def drawer_detail(drawer_id: str, db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return StorageNodeResponse(**StorageService(db).get_drawer_contents(drawer_id))


@router.get("/admin/storage/overview", response_model=AdminStorageOverviewResponse)
def admin_storage_overview(db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    return AdminStorageOverviewResponse(**StorageService(db).get_admin_overview())


@router.post("/admin/storage/locations")
def create_location(payload: StorageLocationCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    location = StorageService(db).create_location(payload.name, payload.code)
    return {"id": str(location.id), "name": location.name, "code": location.code}


@router.patch("/admin/storage/locations/{location_id}")
def update_location(location_id: str, payload: StorageLocationUpdate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    location = StorageService(db).update_location(location_id, payload.name, payload.code)
    return {"id": str(location.id), "name": location.name, "code": location.code}


@router.delete("/admin/storage/locations/{location_id}")
def delete_location(location_id: str, force: bool = False, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    StorageService(db).delete_location(location_id, force=force)
    return {"ok": True}


@router.post("/admin/storage/shelves")
def create_shelf(payload: StorageShelfCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    shelf = StorageService(db).create_shelf(payload.location_id, payload.code, payload.label, payload.layout_blocks)
    return {"id": str(shelf.id), "code": shelf.code, "label": shelf.label, "layout_blocks": shelf.layout_blocks or []}


@router.patch("/admin/storage/shelves/{shelf_id}")
def update_shelf(shelf_id: str, payload: StorageShelfUpdate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    layout_blocks = payload.layout_blocks if "layout_blocks" in payload.model_fields_set else None
    shelf = StorageService(db).update_shelf(shelf_id, payload.code, payload.label, layout_blocks)
    return {"id": str(shelf.id), "code": shelf.code, "label": shelf.label, "layout_blocks": shelf.layout_blocks or []}


@router.delete("/admin/storage/shelves/{shelf_id}")
def delete_shelf(shelf_id: str, force: bool = False, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    StorageService(db).delete_shelf(shelf_id, force=force)
    return {"ok": True}


@router.post("/admin/storage/drawers")
def create_drawer(payload: StorageDrawerCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    drawer = StorageService(db).create_drawer(payload.shelf_id, payload.code)
    return {"id": str(drawer.id), "code": drawer.code}


@router.post("/admin/storage/drawers/bulk")
def create_drawers_bulk(payload: StorageDrawerBulkCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    drawers = StorageService(db).create_drawers_bulk(payload.shelf_id, payload.code_range)
    return {"count": len(drawers), "drawers": [{"id": str(drawer.id), "code": drawer.code} for drawer in drawers]}


@router.patch("/admin/storage/drawers/{drawer_id}")
def update_drawer(drawer_id: str, payload: StorageDrawerUpdate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    drawer = StorageService(db).update_drawer(drawer_id, payload.code)
    return {"id": str(drawer.id), "code": drawer.code}


@router.delete("/admin/storage/drawers/{drawer_id}")
def delete_drawer(drawer_id: str, force: bool = False, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    StorageService(db).delete_drawer(drawer_id, force=force)
    return {"ok": True}


@router.post("/admin/storage/bins")
def create_bin(payload: StorageBinCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    bin_entry = StorageService(db).create_bin(payload.code, payload.shelf_id, payload.drawer_id)
    return {"id": str(bin_entry.id), "code": bin_entry.code}


@router.patch("/admin/storage/bins/{bin_id}")
def update_bin(bin_id: str, payload: StorageBinUpdate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    bin_entry = StorageService(db).update_bin(bin_id, payload.code)
    return {"id": str(bin_entry.id), "code": bin_entry.code}


@router.post("/admin/storage/shelves/{shelf_id}/bins/adjust")
def adjust_shelf_bin_count(shelf_id: str, payload: StorageBinCountAdjust, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    bins = StorageService(db).adjust_bin_count(shelf_id=shelf_id, target_count=payload.target_count, code_prefix=payload.code_prefix)
    return {"count": len(bins)}


@router.post("/admin/storage/drawers/{drawer_id}/bins/adjust")
def adjust_drawer_bin_count(drawer_id: str, payload: StorageBinCountAdjust, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    bins = StorageService(db).adjust_bin_count(drawer_id=drawer_id, target_count=payload.target_count, code_prefix=payload.code_prefix)
    return {"count": len(bins)}
