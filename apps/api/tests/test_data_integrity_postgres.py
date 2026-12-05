import os
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from queue import Queue
from time import monotonic, sleep
from uuid import uuid4

import pytest
from alembic.config import Config
from alembic.migration import MigrationContext
from alembic.operations import Operations
from alembic.script import ScriptDirectory
from fastapi import HTTPException
from sqlalchemy import create_engine, func, select, text
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import sessionmaker

from app.core.database import Base
from app.models.ai import AiCountRun, AiCountRunStatus
from app.models.audit import AuditLog
from app.models.inventory import InventorySession, InventorySessionRow
from app.models.item import Item
from app.models.stock import StockMovement
from app.models.storage import StorageBin, StorageDrawer, StorageLocation, StorageShelf
from app.models.user import User
from app.services.ai_count_service import AiCountService
from app.services.inventory_service import InventoryService
from app.services.reservation_service import ReservationService
from app.services.stock_service import StockService


@pytest.fixture
def postgres_sessions():
    url = os.getenv("MEINLAGER_TEST_POSTGRES_URL")
    if not url:
        pytest.skip("Set MEINLAGER_TEST_POSTGRES_URL to a disposable PostgreSQL database.")
    schema = f"test_integrity_{uuid4().hex}"
    admin = create_engine(url)
    with admin.begin() as conn:
        conn.execute(text(f"CREATE SCHEMA {schema}"))
    engine = create_engine(url, connect_args={"options": f"-csearch_path={schema} -cstatement_timeout=10000"})
    try:
        Base.metadata.create_all(engine)
        yield sessionmaker(engine, autoflush=False)
    finally:
        engine.dispose()
        with admin.begin() as conn:
            conn.execute(text(f"DROP SCHEMA {schema} CASCADE"))
        admin.dispose()


def seed_stock(db):
    actor = User(email="test@example.com", password_hash="unused")
    item = Item(name="Test Item")
    db.add_all([actor, item])
    db.flush()
    actor_id, item_id = actor.id, item.id
    StockService(db).create_movement(item_id, 5, "IN", "TEST", None, actor)
    return actor_id, item_id


def run_contender(pool, owner, sessions, operation, prepare=None):
    pid_queue = Queue()

    def run():
        with sessions() as db:
            preloaded = prepare(db) if prepare is not None else None
            pid_queue.put(db.scalar(select(func.pg_backend_pid())))
            result = operation(db)
            del preloaded
            return result

    future = pool.submit(run)
    try:
        pid = pid_queue.get(timeout=5)
        deadline = monotonic() + 5
        while monotonic() < deadline and not future.done():
            if owner.scalar(select(func.cardinality(func.pg_blocking_pids(pid)))):
                return future
            sleep(0.01)
        pytest.fail("The competing transaction did not wait for the owner lock")
    except BaseException:
        owner.rollback()
        raise


@pytest.mark.parametrize("operation", ["out", "reservation"])
def test_postgres_stock_write_serializes_out_and_reservation_checks(postgres_sessions, operation):
    with postgres_sessions() as owner, ThreadPoolExecutor(max_workers=1) as pool:
        actor_id, item_id = seed_stock(owner)
        stock = StockService(owner)
        stock.create_movement(item_id, 4, "OUT", "TEST", None, owner.get(User, actor_id), commit=False)

        def compete(db):
            actor = db.get(User, actor_id)
            if operation == "out":
                return StockService(db).create_movement(item_id, 2, "OUT", "TEST", None, actor)
            return ReservationService(db).create_reservation(item_id, 2, None, "Concurrent", None, actor)

        future = run_contender(pool, owner, postgres_sessions, compete)
        owner.commit()
        with pytest.raises(HTTPException) as exc:
            future.result(timeout=5)
        assert exc.value.status_code == 409
        code = "STOCK_INSUFFICIENT" if operation == "out" else "RESERVATION_INSUFFICIENT_AVAILABLE"
        assert exc.value.detail["error"]["code"] == code
        assert stock.get_current_stock(item_id) == 1


def test_postgres_concurrent_reservations_cannot_overbook(postgres_sessions):
    with postgres_sessions() as owner, ThreadPoolExecutor(max_workers=1) as pool:
        actor_id, item_id = seed_stock(owner)
        StockService(owner).lock_items([item_id])
        future = run_contender(
            pool, owner, postgres_sessions,
            lambda db: ReservationService(db).create_reservation(item_id, 4, None, "Second", None, db.get(User, actor_id)),
        )
        try:
            ReservationService(owner).create_reservation(item_id, 4, None, "First", None, owner.get(User, actor_id))
        finally:
            owner.rollback()
        with pytest.raises(HTTPException) as exc:
            future.result(timeout=5)
        assert exc.value.detail["error"]["code"] == "RESERVATION_INSUFFICIENT_AVAILABLE"
        assert ReservationService(owner).get_reserved_stock(item_id) == 4


@pytest.mark.parametrize("operation", ["finalize", "edit", "add", "ai_apply"])
def test_postgres_finalize_serializes_session_writes(postgres_sessions, operation):
    with postgres_sessions() as owner, ThreadPoolExecutor(max_workers=1) as pool:
        actor_id, item_id = seed_stock(owner)
        inventory = InventoryService(owner)
        session_id = inventory.create_session("Race", None, None, owner.get(User, actor_id)).id
        row_id = inventory.add_rows(session_id, [{"item_id": item_id}]).rows[0].id
        inventory.update_row(row_id, {"counted_stock": 3})
        run = AiCountRun(
            inventory_session_row_id=row_id, status=AiCountRunStatus.COMPLETED, result_count=4,
            source_image_path="unused.jpg",
        )
        owner.add(run)
        owner.flush()
        run_id = run.id
        owner.commit()
        inventory.repo.lock_session(session_id)

        def compete(db):
            contender = InventoryService(db)
            if operation == "edit":
                return contender.update_row(row_id, {"counted_stock": 4})
            if operation == "add":
                return contender.add_rows(session_id, [{"item_id": item_id}])
            if operation == "ai_apply":
                return AiCountService(db).apply_inventory_row_count_run(row_id, run_id, db.get(User, actor_id))
            return contender.finalize_session(session_id, db.get(User, actor_id))

        future = run_contender(
            pool, owner, postgres_sessions, compete,
            prepare=lambda db: InventoryService(db).get_session(session_id),
        )
        try:
            result = inventory.finalize_session(session_id, owner.get(User, actor_id))
        finally:
            owner.rollback()
        assert result["generated_movements"] == 1
        if operation == "finalize":
            assert future.result(timeout=5) == result
        else:
            with pytest.raises(HTTPException) as exc:
                future.result(timeout=5)
            assert exc.value.detail["error"]["code"] == "INVENTORY_SESSION_READONLY"
        assert StockService(owner).get_current_stock(item_id) == 3
        assert owner.scalar(select(func.count(StockMovement.id)).where(StockMovement.reason == "INVENTORY_FINALIZE")) == 1
        assert owner.scalar(select(func.count(AuditLog.id)).where(AuditLog.action == "finalize")) == 1


def test_postgres_migration_round_trip_enforces_constraints(postgres_sessions):
    api_dir = Path(__file__).resolve().parents[1]
    config = Config(str(api_dir / "alembic.ini"))
    config.set_main_option("script_location", str(api_dir / "alembic"))
    script = ScriptDirectory.from_config(config).get_revision("0013_data_integrity")
    assert script.down_revision == "0012_ai_training"
    with postgres_sessions() as db:
        # Exercise the actual upgrade against the prior schema shape and existing valid rows.
        with Operations.context(MigrationContext.configure(db.connection())):
            script.module.downgrade()
        location = StorageLocation(name="Test")
        item = Item(name="Test")
        inventory = InventorySession(name="Test")
        db.add_all([location, item, inventory])
        db.flush()
        shelf, other_shelf = [StorageShelf(location_id=location.id, code=code) for code in ("A", "B")]
        db.add_all([shelf, other_shelf])
        db.flush()
        drawer = StorageDrawer(shelf_id=shelf.id, code="01")
        db.add(drawer)
        db.flush()
        db.add_all([
            StorageBin(shelf_id=shelf.id, code="1"),
            StorageBin(shelf_id=shelf.id, drawer_id=drawer.id, code="1"),
            StorageBin(drawer_id=drawer.id, code="2"),
            InventorySessionRow(session_id=inventory.id, item_id=item.id, counted_stock=0),
        ])
        db.flush()
        with Operations.context(MigrationContext.configure(db.connection())):
            script.module.upgrade()
            script.module.upgrade()  # Fresh model-created metadata already has these constraints.
        db.commit()
        assert db.scalar(select(func.count(StorageBin.id))) == 3
        other_item = Item(name="Other")
        db.add(other_item)
        db.flush()
        checks = [
            (StorageBin(shelf_id=shelf.id, code="1"), "uq_storage_bin_shelf_code"),
            (StorageBin(shelf_id=other_shelf.id, drawer_id=drawer.id, code="3"), "fk_storage_bin_drawer_shelf"),
            (StorageBin(code="3"), "ck_storage_bin_has_parent"),
            (InventorySessionRow(session_id=inventory.id, item_id=item.id), "uq_inventory_row_session_item"),
            (InventorySessionRow(session_id=inventory.id, item_id=other_item.id, counted_stock=-1), "ck_inventory_row_counted_stock"),
        ]
        for entry, name in checks:
            with pytest.raises(IntegrityError) as exc, db.begin_nested():
                db.add(entry)
                db.flush()
            assert exc.value.orig.diag.constraint_name == name
