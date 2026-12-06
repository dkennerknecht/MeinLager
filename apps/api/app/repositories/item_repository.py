from __future__ import annotations

from decimal import Decimal

from sqlalchemy import and_, func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.models.item import Item
from app.models.media import ItemImage
from app.models.reservation import Reservation, ReservationStatus
from app.models.stock import StockMovement
from app.models.storage import ItemStorageAssignment
from app.models.technical_fields import Attribute, AttributeSetAssignment, ItemAttributeValue
from app.schemas.items import ItemQuickFilter


def _stock_sum():
    return select(func.sum(StockMovement.quantity).label("quantity"))


def _reserved_sum():
    return select(func.sum(Reservation.quantity).label("quantity")).where(Reservation.status == ReservationStatus.ACTIVE)


def _low_stock(current_stock):
    return and_(Item.minimum_stock.is_not(None), current_stock <= Item.minimum_stock)


def _attribute_scope():
    return and_(
        or_(AttributeSetAssignment.category_id.is_(None), AttributeSetAssignment.category_id == Item.category_id),
        or_(AttributeSetAssignment.item_type_id.is_(None), AttributeSetAssignment.item_type_id == Item.item_type_id),
    )


def _missing_attribute():
    # Match the detail view: a saved value row satisfies the requirement.
    return and_(
        Attribute.required.is_(True),
        ~select(ItemAttributeValue.id)
        .where(ItemAttributeValue.item_id == Item.id, ItemAttributeValue.attribute_id == Attribute.id)
        .correlate(Item, Attribute)
        .exists(),
    )


def _has_missing_attributes():
    return (
        select(Attribute.id)
        .select_from(AttributeSetAssignment)
        .join(Attribute, Attribute.attribute_set_id == AttributeSetAssignment.attribute_set_id)
        .where(_attribute_scope(), _missing_attribute())
        .correlate(Item)
        .exists()
    )


class ItemRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list(self) -> list[Item]:
        stmt = select(Item).options(joinedload(Item.category), joinedload(Item.item_type))
        return list(self.db.scalars(stmt).unique().all())

    def matching_items(
        self, q: str | None, category_id: str | None, manufacturer: str | None, quick_filter: ItemQuickFilter | None
    ):
        stmt = select(Item)
        if q and (term := q.strip()):
            stmt = stmt.where(or_(
                Item.name.icontains(term, autoescape=True), Item.manufacturer.icontains(term, autoescape=True),
                Item.article_number.icontains(term, autoescape=True),
            ))
        if category_id:
            stmt = stmt.where(Item.category_id == category_id)
        if manufacturer:
            stmt = stmt.where(Item.manufacturer.icontains(manufacturer, autoescape=True))
        if quick_filter == "low-stock":
            current = _stock_sum().where(StockMovement.item_id == Item.id).scalar_subquery()
            stmt = stmt.where(_low_stock(func.coalesce(current, 0)))
        elif quick_filter == "reserved":
            reserved = _reserved_sum().where(Reservation.item_id == Item.id).scalar_subquery()
            stmt = stmt.where(reserved > 0)
        elif quick_filter == "missing-attributes":
            stmt = stmt.where(_has_missing_attributes())
        elif quick_filter == "incoming":
            stmt = stmt.where(Item.status == "INCOMING")
        return stmt

    def count_matches(self, stmt) -> int:
        return self.db.scalar(stmt.with_only_columns(func.count(), maintain_column_froms=True))

    def list_matches(self, stmt, limit: int, offset: int) -> list[Item]:
        stmt = (
            stmt.options(selectinload(Item.images).joinedload(ItemImage.edit))
            .order_by(func.lower(Item.name), Item.id)
            .offset(offset)
            .limit(limit)
        )
        return list(self.db.scalars(stmt))

    def recent_items(self, limit: int) -> list[Item]:
        stmt = (
            select(Item)
            .options(selectinload(Item.images).joinedload(ItemImage.edit))
            .order_by(Item.updated_at.desc(), Item.created_at.desc(), Item.id)
            .limit(limit)
        )
        return list(self.db.scalars(stmt))

    def dashboard_totals_by_unit(self):
        # Aggregate each ledger separately so movements and reservations cannot multiply each other.
        stock = _stock_sum().add_columns(StockMovement.item_id).group_by(StockMovement.item_id).subquery()
        reserved = _reserved_sum().add_columns(Reservation.item_id).group_by(Reservation.item_id).subquery()
        current_stock = func.coalesce(stock.c.quantity, 0)
        stmt = (
            select(
                Item.unit,
                func.count().label("item_count"),
                func.count().filter(_low_stock(current_stock)).label("low_stock_count"),
                func.count().filter(_has_missing_attributes()).label("missing_attributes_count"),
                func.sum(current_stock).label("current_stock"),
                func.sum(func.coalesce(reserved.c.quantity, 0)).label("reserved_stock"),
            )
            .select_from(Item)
            .outerjoin(stock, stock.c.item_id == Item.id)
            .outerjoin(reserved, reserved.c.item_id == Item.id)
            .group_by(Item.unit)
            .order_by(Item.unit)
        )
        return self.db.execute(stmt).all()

    def stock_by_item(self, item_ids: list[str]) -> tuple[dict[str, Decimal], dict[str, Decimal]]:
        stock = (
            _stock_sum().add_columns(StockMovement.item_id)
            .where(StockMovement.item_id.in_(item_ids))
            .group_by(StockMovement.item_id)
        )
        reserved = (
            _reserved_sum().add_columns(Reservation.item_id)
            .where(Reservation.item_id.in_(item_ids))
            .group_by(Reservation.item_id)
        )
        return (
            {item_id: quantity for quantity, item_id in self.db.execute(stock)},
            {item_id: quantity for quantity, item_id in self.db.execute(reserved)},
        )

    def assignments_by_item(self, item_ids: list[str]) -> dict[str, ItemStorageAssignment]:
        stmt = (
            select(ItemStorageAssignment)
            .options(
                joinedload(ItemStorageAssignment.location),
                joinedload(ItemStorageAssignment.shelf),
                joinedload(ItemStorageAssignment.drawer),
                joinedload(ItemStorageAssignment.bin),
            )
            .where(ItemStorageAssignment.item_id.in_(item_ids))
        )
        return {assignment.item_id: assignment for assignment in self.db.scalars(stmt)}

    def attribute_status_for_items(self, item_ids: list[str]):
        stmt = (
            select(Item.id, Attribute.key, _missing_attribute().label("missing"))
            .join_from(Item, AttributeSetAssignment, _attribute_scope())
            .join(Attribute, Attribute.attribute_set_id == AttributeSetAssignment.attribute_set_id)
            .where(Item.id.in_(item_ids))
            .order_by(AttributeSetAssignment.position, AttributeSetAssignment.id, Attribute.position, Attribute.id)
        )
        return self.db.execute(stmt)

    def get(self, item_id: str) -> Item | None:
        stmt = (
            select(Item)
            .options(joinedload(Item.category), joinedload(Item.item_type), joinedload(Item.images).joinedload(ItemImage.edit))
            .where(Item.id == item_id)
        )
        return self.db.scalars(stmt).unique().first()

    def get_assignment(self, item_id: str) -> ItemStorageAssignment | None:
        return self.db.scalar(select(ItemStorageAssignment).where(ItemStorageAssignment.item_id == item_id))

    def list_images(self, item_id: str) -> list[ItemImage]:
        stmt = select(ItemImage).where(ItemImage.item_id == item_id).order_by(ItemImage.position, ItemImage.created_at)
        return list(self.db.scalars(stmt).all())
