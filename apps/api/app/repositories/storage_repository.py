from __future__ import annotations

from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from app.models.storage import ItemStorageAssignment, StorageBin, StorageDrawer, StorageLocation, StorageShelf
from app.models.item import Item


class StorageRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_locations(self) -> list[StorageLocation]:
        return list(self.db.scalars(select(StorageLocation)).all())

    def list_shelves(self) -> list[StorageShelf]:
        return list(self.db.scalars(select(StorageShelf)).all())

    def list_drawers(self) -> list[StorageDrawer]:
        return list(self.db.scalars(select(StorageDrawer)).all())

    def list_bins(self) -> list[StorageBin]:
        return list(self.db.scalars(select(StorageBin)).all())

    def list_assignments(self) -> list[ItemStorageAssignment]:
        stmt = select(ItemStorageAssignment).options(
            joinedload(ItemStorageAssignment.item).joinedload(Item.images),
            joinedload(ItemStorageAssignment.location),
            joinedload(ItemStorageAssignment.shelf),
            joinedload(ItemStorageAssignment.drawer),
            joinedload(ItemStorageAssignment.bin),
        )
        return list(self.db.scalars(stmt).unique().all())

    def get_shelf(self, shelf_id: str) -> StorageShelf | None:
        return self.db.scalar(select(StorageShelf).where(StorageShelf.id == shelf_id))

    def get_drawer(self, drawer_id: str) -> StorageDrawer | None:
        return self.db.scalar(select(StorageDrawer).where(StorageDrawer.id == drawer_id))

    def find_location(self, *, location_id: str | None = None, code: str | None = None, name: str | None = None) -> StorageLocation | None:
        stmt = select(StorageLocation)
        if location_id:
            stmt = stmt.where(StorageLocation.id == location_id)
        elif code:
            stmt = stmt.where(StorageLocation.code == code)
        elif name:
            stmt = stmt.where(StorageLocation.name == name)
        else:
            return None
        return self.db.scalar(stmt)

    def find_shelf(self, *, shelf_id: str | None = None, location_id: str | None = None, code: str | None = None) -> StorageShelf | None:
        stmt = select(StorageShelf)
        if shelf_id:
            stmt = stmt.where(StorageShelf.id == shelf_id)
        elif location_id and code:
            stmt = stmt.where(StorageShelf.location_id == location_id, StorageShelf.code == code)
        else:
            return None
        return self.db.scalar(stmt)

    def find_drawer(self, *, drawer_id: str | None = None, shelf_id: str | None = None, code: str | None = None) -> StorageDrawer | None:
        stmt = select(StorageDrawer)
        if drawer_id:
            stmt = stmt.where(StorageDrawer.id == drawer_id)
        elif shelf_id and code:
            stmt = stmt.where(StorageDrawer.shelf_id == shelf_id, StorageDrawer.code == code)
        else:
            return None
        return self.db.scalar(stmt)

    def find_bin(
        self,
        *,
        bin_id: str | None = None,
        drawer_id: str | None = None,
        shelf_id: str | None = None,
        code: str | None = None,
    ) -> StorageBin | None:
        stmt = select(StorageBin)
        if bin_id:
            stmt = stmt.where(StorageBin.id == bin_id)
        elif drawer_id and code:
            stmt = stmt.where(StorageBin.drawer_id == drawer_id, StorageBin.code == code)
        elif shelf_id and code:
            stmt = stmt.where(StorageBin.shelf_id == shelf_id, StorageBin.code == code)
        else:
            return None
        return self.db.scalar(stmt)
