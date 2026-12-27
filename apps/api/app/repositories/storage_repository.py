from __future__ import annotations

from collections.abc import Collection

from sqlalchemy import and_, or_, select
from sqlalchemy.orm import Session, joinedload

from app.models.storage import ItemStorageAssignment, StorageBin, StorageDrawer, StorageLocation, StorageShelf
from app.models.item import Item
from app.models.media import ItemImage


class StorageRepository:
    def __init__(self, db: Session) -> None:
        self.db = db

    def list_locations(self) -> list[StorageLocation]:
        return list(self.db.scalars(select(StorageLocation)).all())

    def list_shelves(self, *, location_id: str | None = None) -> list[StorageShelf]:
        stmt = select(StorageShelf)
        if location_id is not None:
            stmt = stmt.where(StorageShelf.location_id == location_id)
        return list(self.db.scalars(stmt))

    def list_drawers(self, *, shelf_ids: Collection[str] | None = None) -> list[StorageDrawer]:
        stmt = select(StorageDrawer)
        if shelf_ids is not None:
            stmt = stmt.where(StorageDrawer.shelf_id.in_(shelf_ids))
        return list(self.db.scalars(stmt))

    def list_existing_drawer_codes(self, shelf_id: str, codes: list[str]) -> set[str]:
        stmt = select(StorageDrawer.code).where(StorageDrawer.shelf_id == shelf_id, StorageDrawer.code.in_(codes))
        return set(self.db.scalars(stmt))

    def list_bins(
        self, *, shelf_ids: Collection[str] | None = None, drawer_ids: Collection[str] | None = None
    ) -> list[StorageBin]:
        stmt = select(StorageBin)
        if shelf_ids is not None or drawer_ids is not None:
            stmt = stmt.where(or_(
                and_(StorageBin.drawer_id.is_(None), StorageBin.shelf_id.in_(shelf_ids or ())),
                StorageBin.drawer_id.in_(drawer_ids or ()),
            ))
        return list(self.db.scalars(stmt))

    def list_assignments(
        self, *, location_id: str | None = None, shelf_ids: Collection[str] | None = None,
        drawer_ids: Collection[str] | None = None,
    ) -> list[ItemStorageAssignment]:
        stmt = select(ItemStorageAssignment).options(
            joinedload(ItemStorageAssignment.item).joinedload(Item.images).joinedload(ItemImage.edit),
            joinedload(ItemStorageAssignment.location),
            joinedload(ItemStorageAssignment.shelf),
            joinedload(ItemStorageAssignment.drawer),
            joinedload(ItemStorageAssignment.bin),
        )
        if drawer_ids is not None:
            stmt = stmt.where(ItemStorageAssignment.drawer_id.in_(drawer_ids))
        elif location_id is not None:
            stmt = stmt.where(or_(
                ItemStorageAssignment.location_id == location_id,
                ItemStorageAssignment.shelf_id.in_(shelf_ids or ()),
            ))
        elif shelf_ids is not None:
            stmt = stmt.where(ItemStorageAssignment.shelf_id.in_(shelf_ids))
        return list(self.db.scalars(stmt).unique().all())

    def occupied_bin_ids(self, bin_ids: Collection[str]) -> set[str]:
        bin_id = ItemStorageAssignment.bin_id
        stmt = select(bin_id).where(bin_id.in_(bin_ids)).distinct()
        return {value for value in self.db.scalars(stmt) if value is not None}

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

    def find_shelf(
        self, *, shelf_id: str | None = None, location_id: str | None = None,
        code: str | None = None, lock: bool = False,
    ) -> StorageShelf | None:
        stmt = select(StorageShelf)
        if shelf_id:
            stmt = stmt.where(StorageShelf.id == shelf_id)
        elif location_id and code is not None:
            stmt = stmt.where(StorageShelf.location_id == location_id, StorageShelf.code == code)
        else:
            return None
        if lock:
            stmt = stmt.with_for_update(key_share=True).execution_options(populate_existing=True)
        return self.db.scalar(stmt)

    def find_drawer(
        self, *, drawer_id: str | None = None, shelf_id: str | None = None,
        code: str | None = None, lock: bool = False,
    ) -> StorageDrawer | None:
        stmt = select(StorageDrawer)
        if drawer_id:
            stmt = stmt.where(StorageDrawer.id == drawer_id)
        elif shelf_id and code is not None:
            stmt = stmt.where(StorageDrawer.shelf_id == shelf_id, StorageDrawer.code == code)
        else:
            return None
        if lock:
            stmt = stmt.with_for_update(key_share=True).execution_options(populate_existing=True)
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
        elif drawer_id and code is not None:
            stmt = stmt.where(StorageBin.drawer_id == drawer_id, StorageBin.code == code)
        elif shelf_id and code is not None:
            stmt = stmt.where(StorageBin.shelf_id == shelf_id, StorageBin.drawer_id.is_(None), StorageBin.code == code)
        else:
            return None
        return self.db.scalar(stmt.execution_options(populate_existing=True))
