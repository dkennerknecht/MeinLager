from decimal import Decimal

import pytest
from fastapi import HTTPException
from sqlalchemy import event, func, select

from app.models.audit import AuditLog
from app.models.inventory import InventorySessionStatus
from app.models.item import Item
from app.models.storage import ItemStorageAssignment
from app.models.user import User
from app.services.inventory_service import InventoryService
from app.services.reservation_service import ReservationService
from app.services.stock_service import StockService
from app.services.storage_service import MAX_BULK_DRAWERS, StorageService


def assert_error(exc, status_code, code):
    assert exc.value.status_code == status_code
    assert exc.value.detail["error"]["code"] == code


def seed_inventory(db, *starting_quantities):
    actor = db.scalar(select(User).where(User.email == "writer@example.com"))
    items = [Item(name=f"Item {i}") for i in range(len(starting_quantities))]
    db.add_all(items)
    db.flush()
    item_ids = [item.id for item in items]
    stock = StockService(db)
    for item_id, quantity in zip(item_ids, starting_quantities, strict=True):
        if quantity:
            stock.create_movement(item_id, quantity, "IN", "TEST", None, actor, commit=False)
    inventory = InventoryService(db)
    session_id = inventory.create_session("Test count", None, None, actor).id
    return actor, item_ids, session_id


def test_finalize_uses_snapshot_delta_and_ignores_skipped_and_uncounted(db_session):
    db = db_session
    actor, item_ids, session_id = seed_inventory(db, 10, 10, 10)
    inventory = InventoryService(db)
    stock = StockService(db)
    session = inventory.add_rows(session_id, [{"item_id": item_id} for item_id in item_ids])
    rows = {row.item_id: row.id for row in session.rows}
    inventory.update_row(rows[item_ids[0]], {"counted_stock": 8})
    inventory.update_row(rows[item_ids[1]], {"counted_stock": 3, "status": "SKIPPED"})
    stock.create_movement(item_ids[0], 5, "IN", "AFTER_SNAPSHOT", None, actor)

    result = inventory.finalize_session(session_id, actor)
    assert result == {"session_id": session_id, "status": "FINALIZED", "generated_movements": 1}
    assert inventory.finalize_session(session_id, actor) == result
    assert [stock.get_current_stock(item_id) for item_id in item_ids] == [13, 10, 10]
    assert {row.item_id: row.status for row in inventory.get_session(session_id).rows} == dict(
        zip(item_ids, ["REVIEWED", "SKIPPED", "OPEN"], strict=True)
    )
    assert db.scalar(select(func.count(AuditLog.id)).where(AuditLog.action == "finalize")) == 1


def test_invalid_finalize_does_not_apply_any_corrections(db_session):
    actor, item_ids, session_id = seed_inventory(db_session, 5, 5)
    inventory = InventoryService(db_session)
    stock = StockService(db_session)
    session = inventory.add_rows(session_id, [{"item_id": item_id} for item_id in item_ids])
    rows = {row.item_id: row.id for row in session.rows}
    inventory.update_row(rows[item_ids[0]], {"counted_stock": 7})
    inventory.update_row(rows[item_ids[1]], {"counted_stock": 1})
    stock.create_movement(item_ids[1], 3, "OUT", "AFTER_SNAPSHOT", None, actor)

    with pytest.raises(HTTPException) as exc:
        inventory.finalize_session(session_id, actor)
    assert_error(exc, 409, "INVENTORY_INSUFFICIENT_STOCK")
    assert [stock.get_current_stock(item_id) for item_id in item_ids] == [5, 2]
    assert inventory.get_session(session_id).status == InventorySessionStatus.DRAFT
    assert db_session.scalar(select(func.count(AuditLog.id))) == 0


def test_inventory_rejects_duplicate_rows_and_blocks_cancelled_sessions(db_session):
    actor, (item_id,), session_id = seed_inventory(db_session, 0)
    inventory = InventoryService(db_session)
    payload = [{"item_id": item_id}]
    with pytest.raises(HTTPException) as exc:
        inventory.add_rows(session_id, payload * 2)
    assert_error(exc, 409, "INVENTORY_ROW_EXISTS")
    assert not inventory.get_session(session_id).rows
    session = inventory.add_rows(session_id, payload)
    row_id = session.rows[0].id
    with pytest.raises(HTTPException) as exc:
        inventory.add_rows(session_id, payload)
    assert_error(exc, 409, "INVENTORY_ROW_EXISTS")
    with pytest.raises(HTTPException) as exc:
        inventory.update_row(row_id, {"counted_stock": -1})
    assert_error(exc, 400, "INVENTORY_INVALID_QUANTITY")
    session.status = InventorySessionStatus.CANCELLED
    db_session.commit()
    for operation in (
        lambda: inventory.add_rows(session_id, []),
        lambda: inventory.update_row(row_id, {"counted_stock": 0}),
        lambda: inventory.finalize_session(session_id, actor),
    ):
        with pytest.raises(HTTPException) as exc:
            operation()
        assert_error(exc, 409, "INVENTORY_SESSION_READONLY")


def test_ledger_validates_persisted_precision_and_keeps_force_reservation(db_session):
    actor, (item_id,), _ = seed_inventory(db_session, 1)
    stock = StockService(db_session)
    reservation = ReservationService(db_session)
    with pytest.raises(HTTPException) as exc:
        stock.create_movement(item_id, Decimal("0.0004"), "IN", "TEST", None, actor)
    assert_error(exc, 400, "STOCK_INVALID_QUANTITY")
    with pytest.raises(HTTPException) as exc:
        reservation.create_reservation(item_id, 0.0004, None, "Test", None, actor)
    assert_error(exc, 400, "RESERVATION_INVALID_QUANTITY")
    reservation.create_reservation(item_id, 2, None, "Forced", None, actor, force=True)
    assert reservation.get_available_stock(item_id) == -1


def test_bin_scopes_allow_same_code_and_reject_mismatched_mixed_path(db_session):
    storage = StorageService(db_session)
    location_id = storage.create_location("Shop", "L").id
    shelf_id = storage.create_shelf(location_id, "A").id
    other_shelf_id = storage.create_shelf(location_id, "B").id
    drawer_id = storage.create_drawer(shelf_id, "01").id
    mixed_id = storage.create_bin("1", shelf_id=shelf_id, drawer_id=drawer_id).id
    direct_id = storage.create_bin("1", shelf_id=shelf_id).id
    assert mixed_id != direct_id
    for operation in (
        lambda: storage.create_bin("2", shelf_id=other_shelf_id, drawer_id=drawer_id),
        lambda: storage.adjust_bin_count(target_count=2, shelf_id=other_shelf_id, drawer_id=drawer_id),
    ):
        with pytest.raises(HTTPException) as exc:
            operation()
        assert_error(exc, 400, "STORAGE_PATH_INVALID")
    with pytest.raises(HTTPException) as exc:
        storage.create_bin("1", shelf_id=shelf_id)
    assert_error(exc, 409, "STORAGE_BIN_EXISTS")

    path = storage.ensure_storage_path(location_code="L", shelf_code="A", drawer_code="01", bin_code="1")
    assert path["bin_id"] == mixed_id
    path = storage.ensure_storage_path(location_code="L", shelf_code="A", bin_code="1")
    assert path["bin_id"] == direct_id


def test_storage_detail_sql_is_scoped_and_includes_shelf_bins(db_session):
    db = db_session
    storage = StorageService(db)
    location_id = storage.create_location("Local").id
    other_location_id = storage.create_location("Other").id
    shelf_id = storage.create_shelf(location_id, "A").id
    other_shelf_id = storage.create_shelf(other_location_id, "B").id
    drawer_id = storage.create_drawer(shelf_id, "01").id
    other_drawer_id = storage.create_drawer(other_shelf_id, "01").id
    direct_id = storage.create_bin("1", shelf_id=shelf_id).id
    drawer_bin_id = storage.create_bin("1", drawer_id=drawer_id).id
    storage.create_bin("1", drawer_id=other_drawer_id)
    direct_item, drawer_item, other_item = [Item(name=name) for name in ("Direct", "Drawer", "Other")]
    db.add_all([direct_item, drawer_item, other_item])
    db.flush()
    db.add_all([
        ItemStorageAssignment(item_id=direct_item.id, location_id=location_id, shelf_id=shelf_id, bin_id=direct_id),
        ItemStorageAssignment(item_id=drawer_item.id, shelf_id=shelf_id, drawer_id=drawer_id, bin_id=drawer_bin_id),
        ItemStorageAssignment(item_id=other_item.id, location_id=other_location_id, shelf_id=other_shelf_id),
    ])
    db.commit()
    statements = []

    def capture(conn, cursor, statement, params, context, executemany):
        statements.append(statement)

    bind = db.get_bind()
    event.listen(bind, "before_cursor_execute", capture)
    try:
        shelf = storage.get_shelf_contents(shelf_id)
        drawer = storage.get_drawer_contents(drawer_id)
        location = storage.get_location_contents(location_id)
    finally:
        event.remove(bind, "before_cursor_execute", capture)

    assert shelf["bins"] == location["shelves"][0]["bins"] == [{"id": direct_id, "code": "1"}]
    assert drawer["bins"] == shelf["drawers"][0]["bins"] == [{"id": drawer_bin_id, "code": "1"}]
    assert {i["item_name"] for i in location["items"]} == {i["item_name"] for i in shelf["items"]} == {"Direct", "Drawer"}
    assert [i["item_name"] for i in drawer["items"]] == ["Drawer"]
    for table in ("item_storage_assignments", "storage_drawers", "storage_bins"):
        matching = [statement for statement in statements if f"FROM {table}" in statement]
        assert len(matching) == 3
        assert all("WHERE" in statement for statement in matching)


def test_bulk_drawer_limit_and_single_duplicate_query(db_session, monkeypatch):
    storage = StorageService(db_session)
    shelf_id = storage.create_shelf(storage.create_location("Bulk").id, "A").id
    with pytest.raises(HTTPException) as exc:
        storage.create_drawers_bulk(shelf_id, f"1-{MAX_BULK_DRAWERS + 1}")
    assert_error(exc, 400, "STORAGE_DRAWER_RANGE_TOO_LARGE")
    assert not storage.repo.list_drawers(shelf_ids=[shelf_id])

    calls = []
    original = storage.repo.list_existing_drawer_codes

    def lookup(scope_id, codes):
        calls.append((scope_id, codes))
        return original(scope_id, codes)

    monkeypatch.setattr(storage.repo, "list_existing_drawer_codes", lookup)
    assert [drawer.code for drawer in storage.create_drawers_bulk(shelf_id, "01-03")] == ["01", "02", "03"]
    assert calls == [(shelf_id, ["01", "02", "03"])]
    with pytest.raises(HTTPException) as exc:
        storage.create_drawers_bulk(shelf_id, "02-04")
    assert_error(exc, 409, "STORAGE_DRAWER_EXISTS")
    assert exc.value.detail["error"]["details"] == {"codes": ["02", "03"]}
    assert len(storage.repo.list_drawers(shelf_ids=[shelf_id])) == 3


def test_shelf_bins_are_exposed_in_storage_detail_responses(admin_client, db_session):
    storage = StorageService(db_session)
    location_id = storage.create_location("Detail").id
    shelf_id = storage.create_shelf(location_id, "A").id
    bin_id = storage.create_bin("1", shelf_id=shelf_id).id

    shelf = admin_client.get(f"/api/v1/storage/shelves/{shelf_id}")
    location = admin_client.get(f"/api/v1/storage/locations/{location_id}")
    assert shelf.status_code == location.status_code == 200
    assert shelf.json()["bins"] == location.json()["shelves"][0]["bins"] == [{"id": bin_id, "code": "1"}]
