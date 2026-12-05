from collections import defaultdict

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.category import Category, ItemType
from app.models.import_export import CatalogNormalizationMode, SuggestionCatalog, SuggestionCatalogValue
from app.models.item import Item
from app.models.technical_fields import AttributeSetAssignment


class SuggestionService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def normalize_value(self, value: str, mode: str = "CASE_INSENSITIVE") -> str:
        if mode == CatalogNormalizationMode.EXACT:
            return value
        if mode == CatalogNormalizationMode.SLUG:
            return value.strip().lower().replace(" ", "-")
        return value.strip().lower()

    def suggest_manufacturers(self, query: str) -> list[str]:
        catalog_values = [value.canonical_value for value in self.suggest_catalog_values("manufacturers", query)]
        stmt = (
            select(Item.manufacturer)
            .where(Item.manufacturer.is_not(None), Item.manufacturer.ilike(f"{query}%"))
            .distinct()
            .order_by(Item.manufacturer)
        )
        values: list[str] = []
        seen: set[str] = set()
        for candidate in [*catalog_values, *[row for row in self.db.scalars(stmt).all() if row]]:
            normalized = candidate.strip().lower()
            if normalized and normalized not in seen:
                values.append(candidate)
                seen.add(normalized)
        return values

    def suggest_catalog_values(self, catalog_key: str, query: str) -> list[SuggestionCatalogValue]:
        catalog = self.db.scalar(select(SuggestionCatalog).where(SuggestionCatalog.key == catalog_key))
        if not catalog:
            raise api_error(404, "CATALOG_NOT_FOUND", "Suggestion catalog not found.")
        normalized = self.normalize_value(query, catalog.normalization_mode)
        stmt = select(SuggestionCatalogValue).where(
            SuggestionCatalogValue.catalog_id == catalog.id,
            SuggestionCatalogValue.is_active.is_(True),
            or_(
                SuggestionCatalogValue.canonical_value.ilike(f"{query}%"),
                SuggestionCatalogValue.normalized_value.ilike(f"{normalized}%"),
            ),
        )
        return list(self.db.scalars(stmt).all())

    def list_catalogs(self) -> list[SuggestionCatalog]:
        return list(self.db.scalars(select(SuggestionCatalog).order_by(SuggestionCatalog.label)).all())

    def list_catalog_values(self, catalog_key: str) -> list[SuggestionCatalogValue]:
        catalog = self.db.scalar(select(SuggestionCatalog).where(SuggestionCatalog.key == catalog_key))
        if not catalog:
            return []
        return self.list_catalog_values_for_id(str(catalog.id))

    def list_catalog_values_for_id(self, catalog_id: str) -> list[SuggestionCatalogValue]:
        stmt = (
            select(SuggestionCatalogValue)
            .where(SuggestionCatalogValue.catalog_id == catalog_id, SuggestionCatalogValue.is_active.is_(True))
            .order_by(SuggestionCatalogValue.canonical_value)
        )
        return list(self.db.scalars(stmt).all())

    def create_catalog(self, key: str, label: str, normalization_mode: str) -> SuggestionCatalog:
        catalog = SuggestionCatalog(key=key, label=label, normalization_mode=CatalogNormalizationMode(normalization_mode))
        self.db.add(catalog)
        self.db.commit()
        self.db.refresh(catalog)
        return catalog

    def add_catalog_value(self, catalog_id: str, canonical_value: str, aliases_json: list[str] | None) -> SuggestionCatalogValue:
        catalog = self.db.get(SuggestionCatalog, catalog_id)
        if not catalog:
            raise api_error(404, "CATALOG_NOT_FOUND", "Suggestion catalog not found.")
        canonical_value = canonical_value.strip()
        if not canonical_value:
            raise api_error(400, "CATALOG_VALUE_EMPTY", "Catalog value must not be empty.")
        normalized_value = self.normalize_value(canonical_value, catalog.normalization_mode)
        existing = self.db.scalar(
            select(SuggestionCatalogValue).where(
                SuggestionCatalogValue.catalog_id == catalog_id,
                SuggestionCatalogValue.normalized_value == normalized_value,
            )
        )
        if existing:
            existing.canonical_value = canonical_value
            existing.aliases_json = aliases_json
            existing.is_active = True
            self.db.commit()
            self.db.refresh(existing)
            return existing
        value = SuggestionCatalogValue(
            catalog_id=catalog_id,
            canonical_value=canonical_value,
            normalized_value=normalized_value,
            aliases_json=aliases_json,
            is_active=True,
        )
        self.db.add(value)
        self.db.commit()
        self.db.refresh(value)
        return value

    def merge_catalog_value(self, value_id: str, target_canonical_value: str) -> SuggestionCatalogValue:
        value = self.db.get(SuggestionCatalogValue, value_id)
        if not value:
            raise api_error(404, "CATALOG_VALUE_NOT_FOUND", "Catalog value not found.")
        value.canonical_value = target_canonical_value
        value.normalized_value = self.normalize_value(target_canonical_value)
        value.is_active = True
        self.db.commit()
        self.db.refresh(value)
        return value

    def list_meta(self) -> dict:
        return {
            "categories": list(self.db.scalars(select(Category).order_by(Category.name)).all()),
            "item_types": list(self.db.scalars(select(ItemType).order_by(ItemType.name)).all()),
            "units": self.list_catalog_values("units"),
        }

    def create_category(self, name: str, icon_name: str | None = None) -> Category:
        category = Category(name=name, icon_name=icon_name)
        self.db.add(category)
        self.db.commit()
        self.db.refresh(category)
        return category

    def list_categories(self) -> list[Category]:
        return list(self.db.scalars(select(Category).order_by(Category.name)).all())

    def update_category(self, category_id: str, name: str | None = None, icon_name: str | None = None) -> Category:
        category = self.db.get(Category, category_id)
        if not category:
            raise api_error(404, "CATEGORY_NOT_FOUND", "Category not found.")
        if name is not None:
            category.name = name
        if icon_name is not None:
            category.icon_name = icon_name
        self.db.commit()
        self.db.refresh(category)
        return category

    def delete_category(self, category_id: str, force: bool = False) -> dict:
        category = self.db.get(Category, category_id)
        if not category:
            raise api_error(404, "CATEGORY_NOT_FOUND", "Category not found.")

        affected_items = list(self.db.scalars(select(Item).where(Item.category_id == category.id)).all())
        affected_item_count = len(affected_items)

        if not force:
            raise api_error(
                409,
                "CATEGORY_DELETE_CONFIRM_REQUIRED",
                f"Kategorie '{category.name}' ist noch {affected_item_count} Artikeln zugewiesen. Confirm deletion again, damit diese Artikel ihre Kategorie verlieren.",
                details={"affected_items": affected_item_count},
            )

        for item in affected_items:
            item.category_id = None

        assignments = list(
            self.db.scalars(
                select(AttributeSetAssignment).where(AttributeSetAssignment.category_id == category.id)
            ).all()
        )
        for assignment in assignments:
            if assignment.item_type_id is not None:
                assignment.category_id = None
            else:
                self.db.delete(assignment)

        self.db.delete(category)
        self.db.commit()

        return {"ok": True, "affected_items": affected_item_count}

    def create_item_type(self, name: str, icon_name: str | None = None) -> ItemType:
        item_type = ItemType(name=name, icon_name=icon_name)
        self.db.add(item_type)
        self.db.commit()
        self.db.refresh(item_type)
        return item_type

    def list_item_types(self) -> list[ItemType]:
        return list(self.db.scalars(select(ItemType).order_by(ItemType.name)).all())

    def update_item_type(self, item_type_id: str, name: str | None = None, icon_name: str | None = None) -> ItemType:
        item_type = self.db.get(ItemType, item_type_id)
        if not item_type:
            raise api_error(404, "ITEM_TYPE_NOT_FOUND", "Item type not found.")
        if name is not None:
            item_type.name = name
        if icon_name is not None:
            item_type.icon_name = icon_name
        self.db.commit()
        self.db.refresh(item_type)
        return item_type
