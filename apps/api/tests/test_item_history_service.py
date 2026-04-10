from sqlalchemy import select, text

from app.models.user import User
from app.repositories.item_repository import ItemRepository
from app.services.audit_service import AuditService
from app.services.item_history_service import ItemHistoryService
from app.services.item_service import ItemService
from app.services.stock_service import StockService


def _get_writer(db_session):
    return db_session.scalar(select(User).where(User.email == "writer@example.com"))


def test_item_history_service_sorts_entries_and_maps_inventory_corrections(db_session):
    writer = _get_writer(db_session)
    item = ItemService(db_session).create_item(
        {
            "name": "Messgerät",
            "manufacturer": "Acme",
            "description": "Digital",
            "unit": "pcs",
        },
        actor_user=writer,
    )
    ItemService(db_session).update_item(str(item.id), {"manufacturer": "Voltcraft"}, actor_user=writer)
    StockService(db_session).create_movement(
        str(item.id),
        2,
        "CORRECTION",
        "INVENTORY_FINALIZE",
        "Inventurdifferenz",
        actor_user=writer,
    )

    history = ItemHistoryService(db_session).list_history(str(item.id))

    assert history[0]["title"] == "Inventurkorrektur"
    assert "Inventurabschluss" in (history[0]["description"] or "")
    assert any(entry["entry_type"] == "ITEM_UPDATED" for entry in history)
    assert history == sorted(history, key=lambda entry: (entry["occurred_at"], entry["id"]), reverse=True)


def test_item_history_service_uses_system_fallback_without_actor(db_session):
    writer = _get_writer(db_session)
    item = ItemService(db_session).create_item(
        {
            "name": "Netzteil",
            "manufacturer": "Acme",
            "description": "Bench PSU",
            "unit": "pcs",
        },
        actor_user=writer,
    )
    StockService(db_session).create_movement(
        str(item.id),
        1,
        "IN",
        "MANUAL",
        "Systemeintrag",
        actor_user=None,
    )

    history = ItemHistoryService(db_session).list_history(str(item.id))
    movement_entry = next(entry for entry in history if entry["entry_type"] == "STOCK_IN")

    assert movement_entry["actor_label"] == "System"


def test_item_history_service_adds_fallback_entries_for_legacy_items_without_audit_logs(db_session):
    writer = _get_writer(db_session)
    item = ItemService(db_session).create_item(
        {
            "name": "Legacy Item",
            "manufacturer": "Acme",
            "description": "Altbestand",
            "unit": "pcs",
        },
        actor_user=writer,
    )

    db_session.execute(text("DELETE FROM audit_logs WHERE entity_type = 'item' AND entity_id = :item_id"), {"item_id": str(item.id)})
    db_session.commit()

    legacy_item = ItemRepository(db_session).get(str(item.id))
    legacy_item.description = "Altbestand geändert"
    db_session.commit()

    history = ItemHistoryService(db_session).list_history(str(item.id))

    assert any(entry["entry_type"] == "ITEM_CREATED" for entry in history)
    assert any(entry["entry_type"] == "ITEM_UPDATED" for entry in history)


def test_item_history_service_includes_ai_count_apply_entries(db_session):
    writer = _get_writer(db_session)
    item = ItemService(db_session).create_item(
        {
            "name": "AI Item",
            "manufacturer": "Acme",
            "description": "AI Test",
            "unit": "pcs",
        },
        actor_user=writer,
    )
    StockService(db_session).create_movement(
        str(item.id),
        3,
        "CORRECTION",
        "AI_COUNT_APPLY",
        "Run abc",
        actor_user=writer,
    )
    AuditService(db_session).log_event(
        entity_type="item",
        entity_id=str(item.id),
        action="AI_COUNT_APPLIED",
        actor_user_id=str(writer.id),
        title="KI-Zählung übernommen",
        description="Soll-Bestand gesetzt",
        meta={"run_id": "abc"},
    )
    db_session.commit()

    history = ItemHistoryService(db_session).list_history(str(item.id))

    assert any(entry["entry_type"] == "AI_COUNT_APPLIED" for entry in history)
    movement_entry = next(entry for entry in history if entry["entry_type"] == "STOCK_CORRECTION")
    assert "KI-Zählung übernommen" in (movement_entry["description"] or "")
