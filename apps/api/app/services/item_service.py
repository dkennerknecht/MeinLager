from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.category import Category, ItemType
from app.models.item import Item
from app.models.storage import ItemStorageAssignment, StorageBin, StorageDrawer, StorageLocation, StorageShelf
from app.repositories.item_repository import ItemRepository
from app.services.reservation_service import ReservationService
from app.services.stock_service import StockService
from app.services.technical_field_service import TechnicalFieldService


class ItemService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = ItemRepository(db)
        self.stock_service = StockService(db)
        self.reservation_service = ReservationService(db)
        self.attribute_service = TechnicalFieldService(db)

    def list_items(
        self,
        q: str | None = None,
        category_id: str | None = None,
        manufacturer: str | None = None,
        limit: int = 50,
        offset: int = 0,
    ) -> list[Item]:
        stmt = select(Item)
        if q:
            stmt = stmt.where(Item.name.ilike(f"%{q}%"))
        if category_id:
            stmt = stmt.where(Item.category_id == category_id)
        if manufacturer:
            stmt = stmt.where(Item.manufacturer.ilike(f"%{manufacturer}%"))
        stmt = stmt.offset(offset).limit(limit)
        return list(self.db.scalars(stmt).all())

    def create_item(self, payload: dict) -> Item:
        self._validate_references(payload)
        item = Item(
            name=payload["name"],
            manufacturer=payload.get("manufacturer"),
            description=payload.get("description"),
            category_id=payload.get("category_id"),
            item_type_id=payload.get("item_type_id"),
            unit=payload.get("unit", "pcs"),
            minimum_stock=payload.get("minimum_stock"),
        )
        self.db.add(item)
        self.db.flush()
        if any(payload.get(key) for key in ["location_id", "shelf_id", "drawer_id", "bin_id"]):
            self.db.add(
                ItemStorageAssignment(
                    item_id=item.id,
                    location_id=payload.get("location_id"),
                    shelf_id=payload.get("shelf_id"),
                    drawer_id=payload.get("drawer_id"),
                    bin_id=payload.get("bin_id"),
                )
            )
        self.db.commit()
        return self.repo.get(str(item.id))

    def get_item(self, item_id: str) -> Item:
        item = self.repo.get(item_id)
        if not item:
            raise api_error(404, "ITEM_NOT_FOUND", "Item not found.")
        return item

    def update_item(self, item_id: str, payload: dict) -> Item:
        item = self.get_item(item_id)
        merged_payload = {
            "category_id": payload.get("category_id", item.category_id),
            "item_type_id": payload.get("item_type_id", item.item_type_id),
            "location_id": payload.get("location_id", self.repo.get_assignment(item_id).location_id if self.repo.get_assignment(item_id) else None),
            "shelf_id": payload.get("shelf_id", self.repo.get_assignment(item_id).shelf_id if self.repo.get_assignment(item_id) else None),
            "drawer_id": payload.get("drawer_id", self.repo.get_assignment(item_id).drawer_id if self.repo.get_assignment(item_id) else None),
            "bin_id": payload.get("bin_id", self.repo.get_assignment(item_id).bin_id if self.repo.get_assignment(item_id) else None),
        }
        self._validate_references(merged_payload)
        for key in ["name", "manufacturer", "description", "category_id", "item_type_id", "unit", "minimum_stock"]:
            if key not in payload:
                continue
            if key in {"name", "unit"} and payload[key] is None:
                continue
            setattr(item, key, payload[key])
        assignment = self.repo.get_assignment(item_id)
        location_keys = ["location_id", "shelf_id", "drawer_id", "bin_id"]
        if any(key in payload for key in location_keys):
            if not assignment:
                assignment = ItemStorageAssignment(item_id=item.id)
                self.db.add(assignment)
            for key in location_keys:
                if key in payload:
                    setattr(assignment, key, payload[key])
        self.db.commit()
        return self.repo.get(item_id)

    def get_item_stats(self, item_id: str) -> tuple[Decimal, Decimal, Decimal]:
        current = self.stock_service.get_current_stock(item_id)
        reserved = self.reservation_service.get_reserved_stock(item_id)
        return current, reserved, current - reserved

    def _validate_references(self, payload: dict) -> None:
        category_id = payload.get("category_id")
        item_type_id = payload.get("item_type_id")
        location_id = payload.get("location_id")
        shelf_id = payload.get("shelf_id")
        drawer_id = payload.get("drawer_id")
        bin_id = payload.get("bin_id")

        if category_id and not self.db.get(Category, category_id):
            raise api_error(404, "CATEGORY_NOT_FOUND", "Category not found.")
        if item_type_id and not self.db.get(ItemType, item_type_id):
            raise api_error(404, "ITEM_TYPE_NOT_FOUND", "Item type not found.")

        location = self.db.get(StorageLocation, location_id) if location_id else None
        shelf = self.db.get(StorageShelf, shelf_id) if shelf_id else None
        drawer = self.db.get(StorageDrawer, drawer_id) if drawer_id else None
        bin_entry = self.db.get(StorageBin, bin_id) if bin_id else None

        if location_id and not location:
            raise api_error(404, "STORAGE_LOCATION_NOT_FOUND", "Storage location not found.")
        if shelf_id and not shelf:
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")
        if drawer_id and not drawer:
            raise api_error(404, "STORAGE_DRAWER_NOT_FOUND", "Drawer not found.")
        if bin_id and not bin_entry:
            raise api_error(404, "STORAGE_BIN_NOT_FOUND", "Bin not found.")

        if location and shelf and shelf.location_id != location.id:
            raise api_error(400, "STORAGE_PATH_INVALID", "Shelf does not belong to the selected location.")
        if drawer and shelf and drawer.shelf_id != shelf.id:
            raise api_error(400, "STORAGE_PATH_INVALID", "Drawer does not belong to the selected shelf.")
        if drawer and location and drawer.shelf and drawer.shelf.location_id != location.id:
            raise api_error(400, "STORAGE_PATH_INVALID", "Drawer does not belong to the selected location.")
        if bin_entry and drawer and bin_entry.drawer_id and bin_entry.drawer_id != drawer.id:
            raise api_error(400, "STORAGE_PATH_INVALID", "Bin does not belong to the selected drawer.")
        if bin_entry and shelf and bin_entry.shelf_id and bin_entry.shelf_id != shelf.id:
            raise api_error(400, "STORAGE_PATH_INVALID", "Bin does not belong to the selected shelf.")
