from collections import defaultdict
from dataclasses import dataclass
from decimal import Decimal

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.category import Category, ItemType
from app.models.import_export import CatalogNormalizationMode, SuggestionCatalog, SuggestionCatalogValue
from app.models.item import Item
from app.models.media import ItemImage
from app.models.storage import ItemStorageAssignment, StorageBin, StorageDrawer, StorageLocation, StorageShelf
from app.models.user import User
from app.repositories.item_repository import ItemRepository
from app.schemas.items import ItemQuickFilter
from app.services.audit_service import AuditService
from app.services.reservation_service import ReservationService
from app.services.stock_service import StockService
from app.services.technical_field_service import TechnicalFieldService


@dataclass
class ItemListEntry:
    item: Item
    title_image: ItemImage | None
    assignment: ItemStorageAssignment | None
    current: Decimal
    reserved: Decimal
    missing: list[str]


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
        return self.repo.list_matches(self.repo.matching_items(q, category_id, manufacturer, None), limit, offset)

    def list_item_page(
        self, q: str | None, category_id: str | None, manufacturer: str | None,
        quick_filter: ItemQuickFilter | None, limit: int, offset: int,
    ) -> tuple[list[ItemListEntry], int]:
        matches = self.repo.matching_items(q, category_id, manufacturer, quick_filter)
        total = self.repo.count_matches(matches)
        items = self.repo.list_matches(matches, limit, offset) if offset < total else []
        return self.describe_items(items), total

    def dashboard_summary(self) -> dict:
        totals = self.repo.dashboard_totals_by_unit()
        return {
            "item_count": sum(row.item_count for row in totals),
            "low_stock_count": sum(row.low_stock_count for row in totals),
            "missing_attributes_count": sum(row.missing_attributes_count for row in totals),
            "stock_by_unit": [
                {"unit": row.unit, "current_stock": row.current_stock, "reserved_stock": row.reserved_stock}
                for row in totals
            ],
        }

    def recent_items(self, limit: int = 3) -> list[ItemListEntry]:
        return self.describe_items(self.repo.recent_items(limit))

    def describe_items(self, items: list[Item]) -> list[ItemListEntry]:
        if not items:
            return []
        item_ids = [item.id for item in items]
        current, reserved = self.repo.stock_by_item(item_ids)
        assignments = self.repo.assignments_by_item(item_ids)
        seen_keys: dict[str, set[str]] = defaultdict(set)
        missing_keys: dict[str, list[str]] = defaultdict(list)
        for item_id, key, missing in self.repo.attribute_status_for_items(item_ids):
            if key in seen_keys[item_id]:
                raise api_error(409, "ATTRIBUTE_KEY_CONFLICT", f"Duplicate attribute key '{key}' in resolved sets.")
            seen_keys[item_id].add(key)
            if missing:
                missing_keys[item_id].append(key)
        return [
            ItemListEntry(
                item=item,
                title_image=min(item.images, key=lambda image: (image.position, image.created_at, image.id), default=None),
                assignment=assignments.get(item.id),
                current=current.get(item.id, Decimal(0)),
                reserved=reserved.get(item.id, Decimal(0)),
                missing=missing_keys[item.id],
            )
            for item in items
        ]

    def create_item(self, payload: dict, actor_user: User | None = None, *, commit: bool = True) -> Item:
        self._validate_references(payload)
        initial_stock = payload.pop("initial_stock", None)
        item = Item(
            name=payload["name"],
            article_number=payload.get("article_number"),
            manufacturer=payload.get("manufacturer"),
            description=payload.get("description"),
            category_id=payload.get("category_id"),
            item_type_id=payload.get("item_type_id"),
            status=self._derive_status_from_storage(payload),
            unit=payload.get("unit", "pcs"),
            minimum_stock=payload.get("minimum_stock"),
        )
        self.db.add(item)
        self.db.flush()
        self._ensure_manufacturer_catalog_value(item.manufacturer)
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
        if initial_stock is not None:
            self.stock_service.create_movement(
                str(item.id),
                initial_stock,
                "IN",
                "INITIAL_STOCK",
                "Initialbestand bei Artikelanlage",
                actor_user,
                commit=False,
            )
        AuditService(self.db).log_event(
            entity_type="item",
            entity_id=str(item.id),
            action="ITEM_CREATED",
            actor_user_id=actor_user.id if actor_user else None,
            title="Artikel erstellt",
            description=item.name,
        )
        if commit:
            self.db.commit()
            return self.repo.get(str(item.id))
        return item

    def get_item(self, item_id: str) -> Item:
        item = self.repo.get(item_id)
        if not item:
            raise api_error(404, "ITEM_NOT_FOUND", "Item not found.")
        return item

    def bulk_update_items(self, item_ids: list[str], payload: dict, actor_user: User | None = None) -> list[Item]:
        normalized_ids = list(dict.fromkeys(item_ids))
        if not normalized_ids:
            raise api_error(400, "ITEM_BULK_EMPTY", "No items selected.")

        refs_payload = {
            key: payload.get(key)
            for key in ["category_id", "item_type_id", "unit", "location_id", "shelf_id", "drawer_id", "bin_id"]
            if key in payload
        }
        if refs_payload:
            self._validate_references(refs_payload)

        items: list[Item] = []
        for item_id in normalized_ids:
            item = self.get_item(item_id)
            before_state = self._build_history_state(item, self.repo.get_assignment(item_id))
            for key in ["manufacturer", "category_id", "item_type_id", "unit", "minimum_stock"]:
                if key in payload:
                    setattr(item, key, payload[key])
            changes = self._build_history_changes(before_state, self._build_history_state(item, self.repo.get_assignment(item_id)))
            if changes:
                AuditService(self.db).log_event(
                    entity_type="item",
                    entity_id=item_id,
                    action="ITEM_UPDATED",
                    actor_user_id=actor_user.id if actor_user else None,
                    title="Artikel aktualisiert",
                    changes=changes,
                )
            items.append(item)
        self.db.commit()
        return [self.repo.get(item_id) for item_id in normalized_ids]

    def bulk_delete_items(self, item_ids: list[str]) -> int:
        normalized_ids = list(dict.fromkeys(item_ids))
        if not normalized_ids:
            raise api_error(400, "ITEM_BULK_EMPTY", "No items selected.")

        deleted_count = 0
        for item_id in normalized_ids:
            item = self.get_item(item_id)
            self.db.delete(item)
            deleted_count += 1
        self.db.commit()
        return deleted_count

    def update_item(self, item_id: str, payload: dict, actor_user: User | None = None) -> Item:
        item = self.get_item(item_id)
        assignment = self.repo.get_assignment(item_id)
        before_state = self._build_history_state(item, assignment)
        merged_payload = {
            "category_id": payload.get("category_id", item.category_id),
            "item_type_id": payload.get("item_type_id", item.item_type_id),
            "unit": payload.get("unit", item.unit),
            "location_id": payload.get("location_id", assignment.location_id if assignment else None),
            "shelf_id": payload.get("shelf_id", assignment.shelf_id if assignment else None),
            "drawer_id": payload.get("drawer_id", assignment.drawer_id if assignment else None),
            "bin_id": payload.get("bin_id", assignment.bin_id if assignment else None),
        }
        self._validate_references(merged_payload)
        for key in ["name", "article_number", "manufacturer", "description", "category_id", "item_type_id", "unit", "minimum_stock"]:
            if key not in payload:
                continue
            if key in {"name", "unit"} and payload[key] is None:
                continue
            setattr(item, key, payload[key])
        location_keys = ["location_id", "shelf_id", "drawer_id", "bin_id"]
        if any(key in payload for key in location_keys):
            if not assignment:
                assignment = ItemStorageAssignment(item_id=item.id)
                self.db.add(assignment)
            for key in location_keys:
                if key in payload:
                    setattr(assignment, key, payload[key])
            item.status = self._derive_status_from_storage(
                {
                    "location_id": assignment.location_id,
                    "shelf_id": assignment.shelf_id,
                    "drawer_id": assignment.drawer_id,
                    "bin_id": assignment.bin_id,
                }
            )
        changes = self._build_history_changes(before_state, self._build_history_state(item, assignment))
        if changes:
            AuditService(self.db).log_event(
                entity_type="item",
                entity_id=item_id,
                action="ITEM_UPDATED",
                actor_user_id=actor_user.id if actor_user else None,
                title="Artikel aktualisiert",
                changes=changes,
            )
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
        unit = payload.get("unit")
        if unit:
            self._validate_unit(unit)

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

        if not (bin_entry or drawer or shelf):
            return

        # A drawer owns its bins even when a legacy row has no redundant shelf_id.
        effective_drawer = bin_entry.drawer if bin_entry else drawer
        if effective_drawer:
            effective_shelf = effective_drawer.shelf
        else:
            effective_shelf = bin_entry.shelf if bin_entry else shelf
        ancestors = (
            (drawer_id, effective_drawer.id if effective_drawer else None),
            (shelf_id, effective_shelf.id if effective_shelf else None),
            (location_id, effective_shelf.location_id if effective_shelf else None),
        )
        if any(supplied and supplied != effective for supplied, effective in ancestors):
            raise api_error(400, "STORAGE_PATH_INVALID", "Selected storage references do not belong to the same path.")

    def _validate_unit(self, unit: str) -> None:
        catalog = self.db.scalar(select(SuggestionCatalog).where(SuggestionCatalog.key == "units"))
        if not catalog:
            return
        normalized_unit = unit.strip().lower()
        stmt = select(SuggestionCatalogValue).where(
            SuggestionCatalogValue.catalog_id == catalog.id,
            SuggestionCatalogValue.is_active.is_(True),
            SuggestionCatalogValue.normalized_value == normalized_unit,
        )
        if not self.db.scalar(stmt):
            raise api_error(400, "UNIT_INVALID", "Unit must be selected from the configured unit catalog.")

    def _ensure_manufacturer_catalog_value(self, manufacturer: str | None) -> None:
        canonical_value = manufacturer.strip() if manufacturer else ""
        if not canonical_value:
            return
        catalog = self.db.scalar(select(SuggestionCatalog).where(SuggestionCatalog.key == "manufacturers"))
        if not catalog:
            return
        normalized_value = self._normalize_catalog_value(canonical_value, catalog.normalization_mode)
        existing = self.db.scalar(
            select(SuggestionCatalogValue).where(
                SuggestionCatalogValue.catalog_id == catalog.id,
                SuggestionCatalogValue.normalized_value == normalized_value,
            )
        )
        if existing:
            existing.canonical_value = canonical_value
            existing.is_active = True
            return
        self.db.add(
            SuggestionCatalogValue(
                catalog_id=catalog.id,
                canonical_value=canonical_value,
                normalized_value=normalized_value,
                is_active=True,
            )
        )

    def _normalize_catalog_value(self, value: str, mode: CatalogNormalizationMode) -> str:
        if mode == CatalogNormalizationMode.EXACT:
            return value
        if mode == CatalogNormalizationMode.SLUG:
            return value.strip().lower().replace(" ", "-")
        return value.strip().lower()

    def _derive_status_from_storage(self, payload: dict) -> str:
        return "STORED" if payload.get("shelf_id") or payload.get("drawer_id") or payload.get("bin_id") else "INCOMING"

    def _build_history_state(self, item: Item, assignment: ItemStorageAssignment | None) -> dict[str, str | None]:
        category = self.db.get(Category, item.category_id) if item.category_id else None
        item_type = self.db.get(ItemType, item.item_type_id) if item.item_type_id else None
        location = self.db.get(StorageLocation, assignment.location_id) if assignment and assignment.location_id else None
        shelf = self.db.get(StorageShelf, assignment.shelf_id) if assignment and assignment.shelf_id else None
        drawer = self.db.get(StorageDrawer, assignment.drawer_id) if assignment and assignment.drawer_id else None
        bin_entry = self.db.get(StorageBin, assignment.bin_id) if assignment and assignment.bin_id else None
        return {
            "name": item.name,
            "article_number": item.article_number,
            "manufacturer": item.manufacturer,
            "description": item.description,
            "category_id": category.name if category else None,
            "item_type_id": item_type.name if item_type else None,
            "unit": item.unit,
            "minimum_stock": self._format_decimal(item.minimum_stock),
            "location_id": self._format_location_label(location),
            "shelf_id": shelf.code if shelf else None,
            "drawer_id": drawer.code if drawer else None,
            "bin_id": bin_entry.code if bin_entry else None,
        }

    def _build_history_changes(self, before_state: dict[str, str | None], after_state: dict[str, str | None]) -> list[dict]:
        labels = {
            "name": "Name",
            "article_number": "Artikelnummer",
            "manufacturer": "Hersteller",
            "description": "Beschreibung",
            "category_id": "Kategorie",
            "item_type_id": "Typ",
            "unit": "Einheit",
            "minimum_stock": "Mindestbestand",
            "location_id": "Lagerort",
            "shelf_id": "Regal",
            "drawer_id": "Schublade",
            "bin_id": "Fach",
        }
        changes: list[dict] = []
        for field, label in labels.items():
            if before_state.get(field) == after_state.get(field):
                continue
            changes.append(
                {
                    "field": field,
                    "label": label,
                    "before": before_state.get(field),
                    "after": after_state.get(field),
                }
            )
        return changes

    def _format_location_label(self, location: StorageLocation | None) -> str | None:
        if not location:
            return None
        return f"{location.code} · {location.name}" if location.code else location.name

    def _format_decimal(self, value: Decimal | None) -> str | None:
        return f"{float(value):g}" if value is not None else None
