from datetime import UTC, datetime, timedelta
from decimal import Decimal

from sqlalchemy import event, select

from app.models.category import Category, ItemType
from app.models.item import Item
from app.models.media import ItemImage
from app.models.reservation import Reservation, ReservationStatus
from app.models.stock import StockMovement
from app.models.storage import ItemStorageAssignment, StorageLocation, StorageShelf
from app.models.technical_fields import Attribute, ItemAttributeValue
from app.services.item_service import ItemService


ITEMS = "/api/v1/items"


def test_filters_and_summary_use_all_items(viewer_client, db_session):
    db = db_session
    category_id = db.scalar(select(Category.id))
    item_type_id = db.scalar(select(ItemType.id))
    voltage_id = db.scalar(select(Attribute.id).where(Attribute.key == "voltage"))
    old = datetime(2026, 1, 1, tzinfo=UTC)
    newer = old + timedelta(days=1)
    regular_items = [
        Item(name=f"Archive {index:03}", status="STORED", updated_at=newer, created_at=old)
        for index in range(101)
    ]
    target = Item(
        name="Zulu", manufacturer="Acme 100%", status="INCOMING", minimum_stock=Decimal("3.125"),
        category_id=category_id, item_type_id=item_type_id, updated_at=old, created_at=old,
    )
    satisfied = Item(
        name="Zebra", manufacturer="Acme 100X", status="STORED", unit="set",
        category_id=category_id, item_type_id=item_type_id, updated_at=old, created_at=old,
    )
    out_of_scope = Item(
        name="Yak", status="STORED", minimum_stock=0, category_id=category_id, updated_at=old, created_at=old,
    )
    location = StorageLocation(code="L1", name="Main")
    db.add_all([*regular_items, target, satisfied, out_of_scope, location])
    db.flush()
    shelf = StorageShelf(code="A", label="Shelf A", location_id=location.id)
    db.add(shelf)
    db.flush()
    db.add_all([
        StockMovement(item_id=target.id, quantity=Decimal("5.125"), movement_type="IN", reason="test"),
        StockMovement(item_id=target.id, quantity=-2, movement_type="OUT", reason="test"),
        StockMovement(item_id=satisfied.id, quantity=2, movement_type="IN", reason="test"),
        Reservation(item_id=target.id, quantity=Decimal("0.375"), target_label="One", status=ReservationStatus.ACTIVE),
        Reservation(item_id=target.id, quantity=Decimal("1.125"), target_label="Two", status=ReservationStatus.ACTIVE),
        Reservation(item_id=satisfied.id, quantity=4, target_label="Old", status=ReservationStatus.RELEASED),
        ItemStorageAssignment(item_id=target.id, location_id=location.id, shelf_id=shelf.id),
        ItemAttributeValue(item_id=satisfied.id, attribute_id=voltage_id, value_number=0),
        *[
            ItemImage(
                item_id=target.id, position=position, relative_path=f"items/{name}.png",
                file_name=f"{name}.png", original_name=f"{name}.png", mime_type="image/png", file_size=10,
            )
            for position, name in [(1, "other"), (0, "title")]
        ],
    ])
    target_id = target.id
    recent_ids = sorted(item.id for item in regular_items)[:3]
    db.commit()

    def page(**params):
        response = viewer_client.get(f"{ITEMS}/page", params=params)
        assert response.status_code == 200, response.text
        return response.json()

    assert all(item["id"] != target_id for item in page(limit=100)["items"])
    assert page(filter="low-stock", limit=1)["total"] == 2  # Includes zero minimum and no movements.
    for quick_filter in ("reserved", "missing-attributes", "incoming"):
        result = page(filter=quick_filter, limit=1)
        assert result["total"] == 1
        assert [item["id"] for item in result["items"]] == [target_id]
    result = page(q="  acME 100% ", category_id=category_id, manufacturer="acme", filter="low-stock", limit=1)
    assert result["total"] == 1
    assert result["limit"] == 1
    assert result["offset"] == 0
    item, = result["items"]
    assert item["id"] == target_id
    assert item["title_image_url"] == "/uploads/items/title.png"
    assert item["storage"]["shelf"]["label"] == "Shelf A"
    assert item["missing_required_attributes"] == ["voltage"]
    assert (item["current_stock"], item["reserved_stock"], item["available_stock"]) == (3.125, 1.5, 1.625)
    assert page(filter="low-stock", limit=1, offset=2) == {"items": [], "total": 2, "limit": 1, "offset": 2}

    response = viewer_client.get(f"{ITEMS}/dashboard-summary")
    assert response.status_code == 200, response.text
    summary = response.json()
    assert summary["item_count"] == 104
    assert summary["low_stock_count"] == 2
    assert summary["missing_attributes_count"] == 1
    assert summary["stock_by_unit"] == [
        {"unit": "pcs", "current_stock": 3.125, "reserved_stock": 1.5},
        {"unit": "set", "current_stock": 2, "reserved_stock": 0},
    ]
    assert [item["id"] for item in summary["recent_items"]] == recent_ids


def test_pages_break_name_ties_by_id_and_preserve_legacy_array(viewer_client, db_session):
    db_session.add_all([Item(id="b", name="Widget"), Item(id="c", name="Another"), Item(id="a", name="widget")])
    db_session.commit()
    first = viewer_client.get(f"{ITEMS}/page", params={"limit": 2}).json()
    second = viewer_client.get(f"{ITEMS}/page", params={"limit": 2, "offset": 2}).json()
    assert first["total"] == second["total"] == 3
    assert [item["id"] for item in first["items"]] == ["c", "a"]
    assert [item["id"] for item in second["items"]] == ["b"]
    assert viewer_client.get(ITEMS, params={"limit": 2}).json() == first["items"]


def test_item_read_routes_validate_input_and_require_authentication(client, viewer_client):
    for params in ({"limit": 0}, {"limit": 101}, {"offset": -1}, {"filter": "unknown"}):
        assert viewer_client.get(f"{ITEMS}/page", params=params).status_code == 422
    assert viewer_client.get(f"{ITEMS}/dashboard-summary").json() == {
        "item_count": 0, "low_stock_count": 0, "missing_attributes_count": 0,
        "stock_by_unit": [], "recent_items": [],
    }
    client.cookies.clear()
    assert client.get(f"{ITEMS}/page").status_code == 401
    assert client.get(f"{ITEMS}/dashboard-summary").status_code == 401


def test_item_page_query_count_is_constant(db_session):
    db_session.add_all([Item(name=f"Part {index}") for index in range(16)])
    db_session.commit()
    statements = []
    connection = db_session.connection()

    def count_selects(_conn, _cursor, statement, _params, _context, _executemany):
        if statement.lstrip().upper().startswith("SELECT"):
            statements.append(statement)

    event.listen(connection, "before_cursor_execute", count_selects)
    try:
        counts = []
        for size in (1, 16):
            entries, total = ItemService(db_session).list_item_page(None, None, None, None, size, 0)
            assert (len(entries), total) == (size, 16)
            counts.append(len(statements))
            statements.clear()
        assert counts[0] == counts[1] <= 7
    finally:
        event.remove(connection, "before_cursor_execute", count_selects)
