from collections import defaultdict

from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.storage import StorageBin, StorageDrawer, StorageLocation, StorageShelf
from app.repositories.storage_repository import StorageRepository


class StorageService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = StorageRepository(db)

    def get_overview(self) -> dict:
        locations = self.repo.list_locations()
        shelves = self.repo.list_shelves()
        drawers = self.repo.list_drawers()
        assignments = self.repo.list_assignments()
        items_by_shelf = defaultdict(list)
        for assignment in assignments:
            if assignment.shelf and assignment.item:
                items_by_shelf[str(assignment.shelf.id)].append(
                    {
                        "item_id": str(assignment.item.id),
                        "item_name": assignment.item.name,
                        "manufacturer": assignment.item.manufacturer,
                    }
                )
        drawers_by_shelf = defaultdict(list)
        for drawer in drawers:
            drawers_by_shelf[str(drawer.shelf_id)].append(
                {
                    "id": str(drawer.id),
                    "code": drawer.code,
                    "label": drawer.label,
                    "name": drawer.label,
                }
            )
        shelf_map = defaultdict(list)
        for shelf in shelves:
            shelf_map[str(shelf.location_id)].append(
                {
                    "id": str(shelf.id),
                    "code": shelf.code,
                    "label": shelf.code,
                    "level_code": shelf.level_code,
                    "row_code": shelf.row_code,
                    "drawers": drawers_by_shelf[str(shelf.id)],
                    "items": items_by_shelf[str(shelf.id)],
                }
            )
        return {
            "locations": [
                {"id": str(location.id), "name": location.name, "code": location.code, "shelves": shelf_map[str(location.id)]}
                for location in locations
            ]
        }

    def get_shelf_contents(self, shelf_id: str) -> dict:
        shelf = self.repo.get_shelf(shelf_id)
        if not shelf:
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")
        assignments = [a for a in self.repo.list_assignments() if a.shelf_id == shelf.id]
        drawers = [drawer for drawer in self.repo.list_drawers() if drawer.shelf_id == shelf.id]
        return {
            "id": str(shelf.id),
            "code": shelf.code,
            "label": shelf.code,
            "level_code": shelf.level_code,
            "row_code": shelf.row_code,
            "drawers": [{"id": str(drawer.id), "code": drawer.code, "label": drawer.label, "name": drawer.label} for drawer in drawers],
            "items": [
                {"item_id": str(a.item.id), "item_name": a.item.name, "manufacturer": a.item.manufacturer} for a in assignments if a.item
            ],
        }

    def get_drawer_contents(self, drawer_id: str) -> dict:
        drawer = self.repo.get_drawer(drawer_id)
        if not drawer:
            raise api_error(404, "STORAGE_DRAWER_NOT_FOUND", "Drawer not found.")
        assignments = [a for a in self.repo.list_assignments() if a.drawer_id == drawer.id]
        return {
            "id": str(drawer.id),
            "code": drawer.code,
            "label": drawer.label,
            "drawers": [],
            "items": [
                {"item_id": str(a.item.id), "item_name": a.item.name, "manufacturer": a.item.manufacturer} for a in assignments if a.item
            ],
        }

    def create_location(self, name: str, code: str | None = None) -> StorageLocation:
        existing = self.repo.find_location(code=code, name=name)
        if existing:
            raise api_error(409, "STORAGE_LOCATION_EXISTS", "Storage location already exists.")
        location = StorageLocation(name=name, code=code)
        self.db.add(location)
        self.db.commit()
        self.db.refresh(location)
        return location

    def create_shelf(self, location_id: str, code: str, level_code: str | None = None, row_code: str | None = None) -> StorageShelf:
        if not self.repo.find_location(location_id=location_id):
            raise api_error(404, "STORAGE_LOCATION_NOT_FOUND", "Storage location not found.")
        if self.repo.find_shelf(location_id=location_id, code=code):
            raise api_error(409, "STORAGE_SHELF_EXISTS", "Shelf already exists in this location.")
        shelf = StorageShelf(location_id=location_id, code=code, level_code=level_code, row_code=row_code)
        self.db.add(shelf)
        self.db.commit()
        self.db.refresh(shelf)
        return shelf

    def create_drawer(self, shelf_id: str, code: str, label: str | None = None) -> StorageDrawer:
        if not self.repo.find_shelf(shelf_id=shelf_id):
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")
        if self.repo.find_drawer(shelf_id=shelf_id, code=code):
            raise api_error(409, "STORAGE_DRAWER_EXISTS", "Drawer already exists on this shelf.")
        drawer = StorageDrawer(shelf_id=shelf_id, code=code, label=label)
        self.db.add(drawer)
        self.db.commit()
        self.db.refresh(drawer)
        return drawer

    def create_bin(self, code: str, shelf_id: str | None = None, drawer_id: str | None = None, label: str | None = None) -> StorageBin:
        if not shelf_id and not drawer_id:
            raise api_error(400, "STORAGE_BIN_INVALID", "Bin requires a shelf_id and/or drawer_id.")
        if shelf_id and not self.repo.find_shelf(shelf_id=shelf_id):
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")
        if drawer_id and not self.repo.find_drawer(drawer_id=drawer_id):
            raise api_error(404, "STORAGE_DRAWER_NOT_FOUND", "Drawer not found.")
        if self.repo.find_bin(shelf_id=shelf_id, drawer_id=drawer_id, code=code):
            raise api_error(409, "STORAGE_BIN_EXISTS", "Bin already exists in this storage path.")
        bin_entry = StorageBin(shelf_id=shelf_id, drawer_id=drawer_id, code=code, label=label)
        self.db.add(bin_entry)
        self.db.commit()
        self.db.refresh(bin_entry)
        return bin_entry

    def ensure_storage_path(
        self,
        *,
        location_name: str | None = None,
        location_code: str | None = None,
        shelf_code: str | None = None,
        drawer_code: str | None = None,
        bin_code: str | None = None,
    ) -> dict[str, str | None]:
        location = None
        shelf = None
        drawer = None
        bin_entry = None
        if location_name or location_code:
            location = self.repo.find_location(code=location_code, name=location_name)
            if not location:
                location = StorageLocation(name=location_name or location_code or "Location", code=location_code)
                self.db.add(location)
                self.db.flush()
        if shelf_code:
            if not location:
                raise api_error(400, "STORAGE_PATH_INVALID", "Shelf requires a location.")
            shelf = self.repo.find_shelf(location_id=str(location.id), code=shelf_code)
            if not shelf:
                shelf = StorageShelf(location_id=str(location.id), code=shelf_code)
                self.db.add(shelf)
                self.db.flush()
        if drawer_code:
            if not shelf:
                raise api_error(400, "STORAGE_PATH_INVALID", "Drawer requires a shelf.")
            drawer = self.repo.find_drawer(shelf_id=str(shelf.id), code=drawer_code)
            if not drawer:
                drawer = StorageDrawer(shelf_id=str(shelf.id), code=drawer_code)
                self.db.add(drawer)
                self.db.flush()
        if bin_code:
            if not shelf and not drawer:
                raise api_error(400, "STORAGE_PATH_INVALID", "Bin requires a shelf or drawer.")
            bin_entry = self.repo.find_bin(
                drawer_id=str(drawer.id) if drawer else None,
                shelf_id=str(shelf.id) if shelf else None,
                code=bin_code,
            )
            if not bin_entry:
                bin_entry = StorageBin(
                    shelf_id=str(shelf.id) if shelf else None,
                    drawer_id=str(drawer.id) if drawer else None,
                    code=bin_code,
                )
                self.db.add(bin_entry)
                self.db.flush()
        self.db.commit()
        return {
            "location_id": str(location.id) if location else None,
            "shelf_id": str(shelf.id) if shelf else None,
            "drawer_id": str(drawer.id) if drawer else None,
            "bin_id": str(bin_entry.id) if bin_entry else None,
        }
