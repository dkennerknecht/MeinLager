from collections import defaultdict
from collections.abc import Iterable
import re

from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.storage import ItemStorageAssignment, StorageBin, StorageDrawer, StorageLocation, StorageShelf
from app.repositories.storage_repository import StorageRepository


class StorageService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = StorageRepository(db)

    def get_overview(self) -> dict:
        locations = self.repo.list_locations()
        shelves = self.repo.list_shelves()
        drawers = self.repo.list_drawers()
        bins = self.repo.list_bins()
        assignments = self.repo.list_assignments()
        items_by_shelf = defaultdict(list)
        for assignment in assignments:
            if assignment.shelf and assignment.item:
                items_by_shelf[str(assignment.shelf.id)].append(
                    {
                        "item_id": str(assignment.item.id),
                        "item_name": assignment.item.name,
                        "manufacturer": assignment.item.manufacturer,
                    }
                )
        bins_by_drawer = defaultdict(list)
        for bin_entry in bins:
            if not bin_entry.drawer_id:
                continue
            bins_by_drawer[str(bin_entry.drawer_id)].append({"id": str(bin_entry.id), "code": bin_entry.code})

        drawers_by_shelf = defaultdict(list)
        for drawer in drawers:
            drawers_by_shelf[str(drawer.shelf_id)].append(
                {
                    "id": str(drawer.id),
                    "code": drawer.code,
                    "label": drawer.code,
                    "name": drawer.code,
                    "bins": bins_by_drawer[str(drawer.id)],
                }
            )
        shelf_map = defaultdict(list)
        for shelf in shelves:
            shelf_map[str(shelf.location_id)].append(
                {
                    "id": str(shelf.id),
                    "code": shelf.code,
                    "label": shelf.label or shelf.code,
                    "layout_blocks": self._normalize_layout_blocks(shelf.layout_blocks),
                    "drawers": drawers_by_shelf[str(shelf.id)],
                    "items": items_by_shelf[str(shelf.id)],
                }
            )
        return {
            "locations": [
                {"id": str(location.id), "name": location.name, "code": location.code, "shelves": shelf_map[str(location.id)]}
                for location in locations
            ]
        }

    def get_admin_overview(self) -> dict:
        locations = self.repo.list_locations()
        shelves = self.repo.list_shelves()
        drawers = self.repo.list_drawers()
        bins = self.repo.list_bins()

        bins_by_drawer = defaultdict(list)
        bins_by_shelf = defaultdict(list)
        for bin_entry in bins:
            payload = {"id": str(bin_entry.id), "code": bin_entry.code}
            if bin_entry.drawer_id:
                bins_by_drawer[str(bin_entry.drawer_id)].append(payload)
            elif bin_entry.shelf_id:
                bins_by_shelf[str(bin_entry.shelf_id)].append(payload)

        drawers_by_shelf = defaultdict(list)
        for drawer in drawers:
            drawers_by_shelf[str(drawer.shelf_id)].append(
                {
                    "id": str(drawer.id),
                    "code": drawer.code,
                    "bins": bins_by_drawer[str(drawer.id)],
                }
            )

        shelves_by_location = defaultdict(list)
        for shelf in shelves:
            shelves_by_location[str(shelf.location_id)].append(
                {
                    "id": str(shelf.id),
                    "code": shelf.code,
                    "label": shelf.label,
                    "layout_blocks": self._normalize_layout_blocks(shelf.layout_blocks),
                    "drawers": drawers_by_shelf[str(shelf.id)],
                    "bins": bins_by_shelf[str(shelf.id)],
                }
            )

        return {
            "locations": [
                {
                    "id": str(location.id),
                    "name": location.name,
                    "code": location.code,
                    "shelves": shelves_by_location[str(location.id)],
                }
                for location in locations
            ]
        }

    def get_location_contents(self, location_id: str) -> dict:
        location = self.repo.find_location(location_id=location_id)
        if not location:
            raise api_error(404, "STORAGE_LOCATION_NOT_FOUND", "Storage location not found.")

        shelves = sorted(
            [shelf for shelf in self.repo.list_shelves() if str(shelf.location_id) == location_id],
            key=lambda shelf: shelf.code or "",
        )
        shelf_ids = {str(shelf.id) for shelf in shelves}
        drawers = sorted(
            [drawer for drawer in self.repo.list_drawers() if str(drawer.shelf_id) in shelf_ids],
            key=lambda drawer: (next((shelf.code or "" for shelf in shelves if str(shelf.id) == str(drawer.shelf_id)), ""), drawer.code or ""),
        )
        assignments = [
            assignment
            for assignment in self.repo.list_assignments()
            if str(assignment.location_id) == location_id or (assignment.shelf_id and str(assignment.shelf_id) in shelf_ids)
        ]
        bins_by_drawer: dict[str, list] = defaultdict(list)
        for bin_entry in self.repo.list_bins():
            if bin_entry.drawer_id:
                bins_by_drawer[str(bin_entry.drawer_id)].append(bin_entry)
        for drawer_bins in bins_by_drawer.values():
            drawer_bins.sort(key=lambda bin_entry: (int(bin_entry.code) if str(bin_entry.code).isdigit() else 10_000, str(bin_entry.code)))

        def format_storage_path(assignment: ItemStorageAssignment) -> str:
            parts = [
                assignment.location.code if assignment.location and assignment.location.code else assignment.location.name if assignment.location else None,
                assignment.shelf.code if assignment.shelf else None,
                assignment.drawer.code if assignment.drawer else None,
                assignment.bin.code if assignment.bin else None,
            ]
            return " / ".join(part for part in parts if part)

        drawers_by_shelf = defaultdict(list)
        for drawer in drawers:
            drawers_by_shelf[str(drawer.shelf_id)].append(
                {
                    "id": str(drawer.id),
                    "code": drawer.code,
                    "label": drawer.code,
                    "name": drawer.code,
                    "bins": [{"id": str(bin_entry.id), "code": bin_entry.code} for bin_entry in bins_by_drawer[str(drawer.id)]],
                    **self._get_drawer_occupancy(drawer, assignments, bins_by_drawer[str(drawer.id)]),
                }
            )

        return {
            "id": str(location.id),
            "name": location.name,
            "code": location.code,
            "shelves": [
                {
                    "id": str(shelf.id),
                    "code": shelf.code,
                    "label": shelf.label or shelf.code,
                    "layout_blocks": self._normalize_layout_blocks(shelf.layout_blocks),
                    "drawers": drawers_by_shelf[str(shelf.id)],
                }
                for shelf in shelves
            ],
            "items": [
                {
                    "item_id": str(assignment.item.id),
                    "item_name": assignment.item.name,
                    "manufacturer": assignment.item.manufacturer,
                    "title_image_url": f"/uploads/{assignment.item.images[0].relative_path}" if assignment.item and assignment.item.images else None,
                    "location_id": str(assignment.location.id) if assignment.location else None,
                    "location_name": assignment.location.name if assignment.location else None,
                    "location_code": assignment.location.code if assignment.location else None,
                    "shelf_id": str(assignment.shelf.id) if assignment.shelf else None,
                    "shelf_code": assignment.shelf.code if assignment.shelf else None,
                    "shelf_label": assignment.shelf.label if assignment.shelf else None,
                    "drawer_id": str(assignment.drawer.id) if assignment.drawer else None,
                    "drawer_code": assignment.drawer.code if assignment.drawer else None,
                    "bin_id": str(assignment.bin.id) if assignment.bin else None,
                    "bin_code": assignment.bin.code if assignment.bin else None,
                    "storage_path": format_storage_path(assignment),
                }
                for assignment in assignments
                if assignment.item
            ],
        }

    def get_shelf_contents(self, shelf_id: str) -> dict:
        shelf = self.repo.get_shelf(shelf_id)
        if not shelf:
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")
        assignments = [a for a in self.repo.list_assignments() if a.shelf_id == shelf.id]
        drawers = sorted([drawer for drawer in self.repo.list_drawers() if drawer.shelf_id == shelf.id], key=lambda drawer: drawer.code or "")
        bins_by_drawer: dict[str, list] = defaultdict(list)
        for bin_entry in self.repo.list_bins():
            if bin_entry.drawer_id:
                bins_by_drawer[str(bin_entry.drawer_id)].append(bin_entry)
        for drawer_bins in bins_by_drawer.values():
            drawer_bins.sort(key=lambda bin_entry: (int(bin_entry.code) if str(bin_entry.code).isdigit() else 10_000, str(bin_entry.code)))

        def format_storage_path(assignment: ItemStorageAssignment) -> str:
            parts = [
                assignment.location.code if assignment.location and assignment.location.code else assignment.location.name if assignment.location else None,
                assignment.shelf.code if assignment.shelf else None,
                assignment.drawer.code if assignment.drawer else None,
                assignment.bin.code if assignment.bin else None,
            ]
            return " / ".join(part for part in parts if part)

        return {
            "id": str(shelf.id),
            "code": shelf.code,
            "label": shelf.label or shelf.code,
            "layout_blocks": self._normalize_layout_blocks(shelf.layout_blocks),
            "drawers": [
                {
                    "id": str(drawer.id),
                    "code": drawer.code,
                    "label": drawer.code,
                    "name": drawer.code,
                    "bins": [{"id": str(bin_entry.id), "code": bin_entry.code} for bin_entry in bins_by_drawer[str(drawer.id)]],
                    **self._get_drawer_occupancy(drawer, assignments, bins_by_drawer[str(drawer.id)]),
                }
                for drawer in drawers
            ],
            "items": [
                {
                    "item_id": str(a.item.id),
                    "item_name": a.item.name,
                    "manufacturer": a.item.manufacturer,
                    "title_image_url": f"/uploads/{a.item.images[0].relative_path}" if a.item and a.item.images else None,
                    "location_id": str(a.location.id) if a.location else None,
                    "location_name": a.location.name if a.location else None,
                    "location_code": a.location.code if a.location else None,
                    "shelf_id": str(a.shelf.id) if a.shelf else None,
                    "shelf_code": a.shelf.code if a.shelf else None,
                    "shelf_label": a.shelf.label if a.shelf else None,
                    "drawer_id": str(a.drawer.id) if a.drawer else None,
                    "drawer_code": a.drawer.code if a.drawer else None,
                    "bin_id": str(a.bin.id) if a.bin else None,
                    "bin_code": a.bin.code if a.bin else None,
                    "storage_path": format_storage_path(a),
                }
                for a in assignments
                if a.item
            ],
        }

    def get_drawer_contents(self, drawer_id: str) -> dict:
        drawer = self.repo.get_drawer(drawer_id)
        if not drawer:
            raise api_error(404, "STORAGE_DRAWER_NOT_FOUND", "Drawer not found.")
        assignments = [a for a in self.repo.list_assignments() if a.drawer_id == drawer.id]
        bins = sorted(
            [bin_entry for bin_entry in self.repo.list_bins() if bin_entry.drawer_id == drawer.id],
            key=lambda bin_entry: (int(bin_entry.code) if str(bin_entry.code).isdigit() else 10_000, str(bin_entry.code)),
        )

        def format_storage_path(assignment: ItemStorageAssignment) -> str:
            parts = [
                assignment.location.code if assignment.location and assignment.location.code else assignment.location.name if assignment.location else None,
                assignment.shelf.code if assignment.shelf else None,
                assignment.drawer.code if assignment.drawer else None,
                assignment.bin.code if assignment.bin else None,
            ]
            return " / ".join(part for part in parts if part)

        return {
            "id": str(drawer.id),
            "code": drawer.code,
            "label": drawer.code,
            "layout_blocks": [],
            "drawers": [],
            "bins": [{"id": str(bin_entry.id), "code": bin_entry.code} for bin_entry in bins],
            "items": [
                {
                    "item_id": str(a.item.id),
                    "item_name": a.item.name,
                    "manufacturer": a.item.manufacturer,
                    "title_image_url": f"/uploads/{a.item.images[0].relative_path}" if a.item and a.item.images else None,
                    "location_id": str(a.location.id) if a.location else None,
                    "location_name": a.location.name if a.location else None,
                    "location_code": a.location.code if a.location else None,
                    "shelf_id": str(a.shelf.id) if a.shelf else None,
                    "shelf_code": a.shelf.code if a.shelf else None,
                    "shelf_label": a.shelf.label if a.shelf else None,
                    "drawer_id": str(a.drawer.id) if a.drawer else None,
                    "drawer_code": a.drawer.code if a.drawer else None,
                    "bin_id": str(a.bin.id) if a.bin else None,
                    "bin_code": a.bin.code if a.bin else None,
                    "storage_path": format_storage_path(a),
                }
                for a in assignments
                if a.item
            ],
            "bin_count": len(bins),
        }

    def create_location(self, name: str, code: str | None = None) -> StorageLocation:
        existing = self.repo.find_location(code=code, name=name)
        if existing:
            raise api_error(409, "STORAGE_LOCATION_EXISTS", "Storage location already exists.")
        location = StorageLocation(name=name, code=code)
        self.db.add(location)
        self.db.commit()
        self.db.refresh(location)
        return location

    def create_shelf(self, location_id: str, code: str, label: str | None = None, layout_blocks: list[dict] | None = None) -> StorageShelf:
        if not self.repo.find_location(location_id=location_id):
            raise api_error(404, "STORAGE_LOCATION_NOT_FOUND", "Storage location not found.")
        if self.repo.find_shelf(location_id=location_id, code=code):
            raise api_error(409, "STORAGE_SHELF_EXISTS", "Shelf already exists in this location.")
        normalized_layout = self._normalize_layout_blocks(layout_blocks)
        shelf = StorageShelf(location_id=location_id, code=code, label=label, layout_blocks=normalized_layout)
        self.db.add(shelf)
        self.db.flush()
        self._reconcile_drawers_for_layout(str(shelf.id), normalized_layout)
        self.db.commit()
        self.db.refresh(shelf)
        return shelf

    def create_drawer(self, shelf_id: str, code: str) -> StorageDrawer:
        if not self.repo.find_shelf(shelf_id=shelf_id):
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")
        if self.repo.find_drawer(shelf_id=shelf_id, code=code):
            raise api_error(409, "STORAGE_DRAWER_EXISTS", "Drawer already exists on this shelf.")
        drawer = StorageDrawer(shelf_id=shelf_id, code=code, label=None)
        self.db.add(drawer)
        self.db.commit()
        self.db.refresh(drawer)
        return drawer

    def create_drawers_bulk(self, shelf_id: str, code_range: str) -> list[StorageDrawer]:
        if not self.repo.find_shelf(shelf_id=shelf_id):
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")

        normalized_range = code_range.strip()
        match = re.fullmatch(r"([A-Za-z0-9]+)\s*-\s*([A-Za-z0-9]+)", normalized_range)
        if not match:
            raise api_error(400, "STORAGE_DRAWER_RANGE_INVALID", "Drawer range must look like 01-30.")

        start_code, end_code = match.groups()
        if not (start_code.isdigit() and end_code.isdigit()):
            raise api_error(400, "STORAGE_DRAWER_RANGE_INVALID", "Drawer range must use numeric codes like 01-30.")

        start = int(start_code)
        end = int(end_code)
        if end < start:
            raise api_error(400, "STORAGE_DRAWER_RANGE_INVALID", "Drawer range end must be greater than or equal to the start.")

        width = max(len(start_code), len(end_code))
        codes = [str(index).zfill(width) for index in range(start, end + 1)]
        conflicts = [code for code in codes if self.repo.find_drawer(shelf_id=shelf_id, code=code)]
        if conflicts:
            raise api_error(
                409,
                "STORAGE_DRAWER_EXISTS",
                "One or more drawers already exist on this shelf.",
                {"codes": conflicts},
            )

        drawers: list[StorageDrawer] = []
        for code in codes:
            drawer = StorageDrawer(shelf_id=shelf_id, code=code, label=None)
            self.db.add(drawer)
            drawers.append(drawer)

        self.db.commit()
        for drawer in drawers:
            self.db.refresh(drawer)
        return drawers

    def create_bin(self, code: str, shelf_id: str | None = None, drawer_id: str | None = None) -> StorageBin:
        if not shelf_id and not drawer_id:
            raise api_error(400, "STORAGE_BIN_INVALID", "Bin requires a shelf_id and/or drawer_id.")
        if shelf_id and not self.repo.find_shelf(shelf_id=shelf_id):
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")
        if drawer_id and not self.repo.find_drawer(drawer_id=drawer_id):
            raise api_error(404, "STORAGE_DRAWER_NOT_FOUND", "Drawer not found.")
        if self.repo.find_bin(shelf_id=shelf_id, drawer_id=drawer_id, code=code):
            raise api_error(409, "STORAGE_BIN_EXISTS", "Bin already exists in this storage path.")
        bin_entry = StorageBin(shelf_id=shelf_id, drawer_id=drawer_id, code=code, label=None)
        self.db.add(bin_entry)
        self.db.commit()
        self.db.refresh(bin_entry)
        return bin_entry

    def update_location(self, location_id: str, name: str, code: str | None = None) -> StorageLocation:
        location = self.repo.find_location(location_id=location_id)
        if not location:
            raise api_error(404, "STORAGE_LOCATION_NOT_FOUND", "Storage location not found.")
        code_normalized = code or None
        if code_normalized:
            conflict = self.repo.find_location(code=code_normalized)
            if conflict and conflict.id != location.id:
                raise api_error(409, "STORAGE_LOCATION_EXISTS", "Storage location code already exists.")
        location.name = name
        location.code = code_normalized
        self.db.commit()
        self.db.refresh(location)
        return location

    def update_shelf(self, shelf_id: str, code: str, label: str | None = None, layout_blocks: list[dict] | None = None) -> StorageShelf:
        shelf = self.repo.find_shelf(shelf_id=shelf_id)
        if not shelf:
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")
        conflict = self.repo.find_shelf(location_id=str(shelf.location_id), code=code)
        if conflict and conflict.id != shelf.id:
            raise api_error(409, "STORAGE_SHELF_EXISTS", "Shelf already exists in this location.")
        shelf.code = code
        shelf.label = label
        if layout_blocks is not None:
            normalized_layout = self._normalize_layout_blocks(layout_blocks)
            shelf.layout_blocks = normalized_layout
            self._reconcile_drawers_for_layout(str(shelf.id), normalized_layout)
        self.db.commit()
        self.db.refresh(shelf)
        return shelf

    def _normalize_layout_blocks(self, layout_blocks: list[dict] | None) -> list[dict]:
        if not layout_blocks:
            return []
        normalized: list[dict] = []
        prepared_blocks = [block.model_dump() if hasattr(block, "model_dump") else dict(block) for block in layout_blocks]
        for index, block in enumerate(sorted(prepared_blocks, key=lambda entry: int(entry.get("position", 0)))):
            rows = int(block["rows"])
            columns = int(block["columns"])
            if rows < 1 or columns < 1:
                raise api_error(400, "STORAGE_LAYOUT_INVALID", "Layout rows and columns must be greater than zero.")
            normalized.append({"rows": rows, "columns": columns, "position": index})
        return normalized

    def _get_drawer_occupancy(self, drawer: StorageDrawer, assignments: list[ItemStorageAssignment], bins: list[StorageBin]) -> dict:
        drawer_assignments = [assignment for assignment in assignments if assignment.drawer_id == drawer.id]
        item_count = len(drawer_assignments)
        bin_count = len(bins)
        occupied_bins = {str(assignment.bin_id) for assignment in drawer_assignments if assignment.bin_id}
        occupied_bin_count = len(occupied_bins)
        if drawer_assignments and occupied_bin_count == 0 and bin_count > 0:
            occupied_bin_count = 1

        if bin_count > 0:
            if occupied_bin_count == 0:
                occupancy_state = "FREE"
            elif occupied_bin_count >= bin_count:
                occupancy_state = "FULL"
            else:
                occupancy_state = "PARTIAL"
        else:
            occupancy_state = "FULL" if item_count > 0 else "FREE"

        return {
            "item_count": item_count,
            "bin_count": bin_count,
            "occupied_bin_count": occupied_bin_count,
            "is_empty": item_count == 0,
            "occupancy_state": occupancy_state,
        }

    def _reconcile_drawers_for_layout(self, shelf_id: str, layout_blocks: list[dict]) -> None:
        required_count = sum(block["rows"] * block["columns"] for block in layout_blocks)
        existing_drawers = sorted(
            [drawer for drawer in self.repo.list_drawers() if str(drawer.shelf_id) == shelf_id],
            key=lambda drawer: drawer.code or "",
        )
        assignments = [assignment for assignment in self.repo.list_assignments() if assignment.drawer_id and str(assignment.drawer_id) in {str(drawer.id) for drawer in existing_drawers}]
        assignments_by_drawer = {str(assignment.drawer_id) for assignment in assignments if assignment.drawer_id}
        bins_by_drawer = defaultdict(list)
        for bin_entry in self.repo.list_bins():
            if bin_entry.drawer_id and str(bin_entry.drawer_id) in {str(drawer.id) for drawer in existing_drawers}:
                bins_by_drawer[str(bin_entry.drawer_id)].append(bin_entry)

        if len(existing_drawers) > required_count:
            remove_count = len(existing_drawers) - required_count
            removable_drawers = [
                drawer
                for drawer in reversed(existing_drawers)
                if str(drawer.id) not in assignments_by_drawer and not bins_by_drawer[str(drawer.id)]
            ]
            if len(removable_drawers) < remove_count:
                raise api_error(
                    409,
                    "STORAGE_LAYOUT_SHRINK_BLOCKED",
                    "Layout cannot be reduced because one or more surplus drawers still contain bins or assigned items.",
                )
            for drawer in removable_drawers[:remove_count]:
                self.db.delete(drawer)
            self.db.flush()
            existing_drawers = sorted(
                [drawer for drawer in self.repo.list_drawers() if str(drawer.shelf_id) == shelf_id],
                key=lambda drawer: drawer.code or "",
            )

        if required_count <= 0 or len(existing_drawers) >= required_count:
            return

        numeric_codes = [int(drawer.code) for drawer in existing_drawers if drawer.code and drawer.code.isdigit()]
        existing_codes = {drawer.code for drawer in existing_drawers}
        width = max(
            2,
            len(str(required_count)),
            max((len(drawer.code) for drawer in existing_drawers if drawer.code and drawer.code.isdigit()), default=0),
        )
        next_number = max(numeric_codes, default=0) + 1

        while len(existing_drawers) < required_count:
            code = str(next_number).zfill(width)
            next_number += 1
            if code in existing_codes:
                continue
            drawer = StorageDrawer(shelf_id=shelf_id, code=code, label=None)
            self.db.add(drawer)
            self.db.flush()
            existing_drawers.append(drawer)
            existing_codes.add(code)

    def update_drawer(self, drawer_id: str, code: str) -> StorageDrawer:
        drawer = self.repo.find_drawer(drawer_id=drawer_id)
        if not drawer:
            raise api_error(404, "STORAGE_DRAWER_NOT_FOUND", "Drawer not found.")
        conflict = self.repo.find_drawer(shelf_id=str(drawer.shelf_id), code=code)
        if conflict and conflict.id != drawer.id:
            raise api_error(409, "STORAGE_DRAWER_EXISTS", "Drawer already exists on this shelf.")
        drawer.code = code
        drawer.label = None
        self.db.commit()
        self.db.refresh(drawer)
        return drawer

    def update_bin(self, bin_id: str, code: str) -> StorageBin:
        bin_entry = self.repo.find_bin(bin_id=bin_id)
        if not bin_entry:
            raise api_error(404, "STORAGE_BIN_NOT_FOUND", "Bin not found.")
        conflict = self.repo.find_bin(
            drawer_id=str(bin_entry.drawer_id) if bin_entry.drawer_id else None,
            shelf_id=str(bin_entry.shelf_id) if bin_entry.shelf_id else None,
            code=code,
        )
        if conflict and conflict.id != bin_entry.id:
            raise api_error(409, "STORAGE_BIN_EXISTS", "Bin already exists in this storage path.")
        bin_entry.code = code
        bin_entry.label = None
        self.db.commit()
        self.db.refresh(bin_entry)
        return bin_entry

    def delete_location(self, location_id: str, force: bool = False) -> None:
        location = self.repo.find_location(location_id=location_id)
        if not location:
            raise api_error(404, "STORAGE_LOCATION_NOT_FOUND", "Storage location not found.")

        shelves = [shelf for shelf in self.repo.list_shelves() if str(shelf.location_id) == location_id]
        shelf_ids = {str(shelf.id) for shelf in shelves}
        drawers = [drawer for drawer in self.repo.list_drawers() if str(drawer.shelf_id) in shelf_ids]
        drawer_ids = {str(drawer.id) for drawer in drawers}
        bins = [
            bin_entry
            for bin_entry in self.repo.list_bins()
            if (bin_entry.shelf_id and str(bin_entry.shelf_id) in shelf_ids) or (bin_entry.drawer_id and str(bin_entry.drawer_id) in drawer_ids)
        ]
        bin_ids = {str(bin_entry.id) for bin_entry in bins}
        assignments = [
            assignment
            for assignment in self.repo.list_assignments()
            if str(assignment.location_id) == location_id
            or (assignment.shelf_id and str(assignment.shelf_id) in shelf_ids)
            or (assignment.drawer_id and str(assignment.drawer_id) in drawer_ids)
            or (assignment.bin_id and str(assignment.bin_id) in bin_ids)
        ]

        if assignments:
            raise api_error(
                409,
                "STORAGE_LOCATION_DELETE_BLOCKED",
                "Location cannot be deleted because items are still assigned to this structure.",
            )

        if (shelves or drawers or bins) and not force:
            raise api_error(
                409,
                "STORAGE_LOCATION_DELETE_CONFIRM_REQUIRED",
                "Location contains shelves, drawers or bins. Confirm deletion again to remove the full structure.",
                {"shelf_count": len(shelves), "drawer_count": len(drawers), "bin_count": len(bins)},
            )

        self.db.delete(location)
        self.db.commit()

    def delete_shelf(self, shelf_id: str, force: bool = False) -> None:
        shelf = self.repo.find_shelf(shelf_id=shelf_id)
        if not shelf:
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")

        drawers = [drawer for drawer in self.repo.list_drawers() if str(drawer.shelf_id) == shelf_id]
        drawer_ids = {str(drawer.id) for drawer in drawers}
        bins = [
            bin_entry
            for bin_entry in self.repo.list_bins()
            if (bin_entry.shelf_id and str(bin_entry.shelf_id) == shelf_id) or (bin_entry.drawer_id and str(bin_entry.drawer_id) in drawer_ids)
        ]
        bin_ids = {str(bin_entry.id) for bin_entry in bins}
        assignments = [
            assignment
            for assignment in self.repo.list_assignments()
            if str(assignment.shelf_id) == shelf_id
            or (assignment.drawer_id and str(assignment.drawer_id) in drawer_ids)
            or (assignment.bin_id and str(assignment.bin_id) in bin_ids)
        ]

        if (drawers or bins) and not force:
            raise api_error(
                409,
                "STORAGE_SHELF_DELETE_CONFIRM_REQUIRED",
                "Shelf contains drawers or bins. Confirm deletion again to remove the full structure.",
                {"drawer_count": len(drawers), "bin_count": len(bins)},
            )

        for assignment in assignments:
            assignment.shelf_id = None
            assignment.drawer_id = None
            assignment.bin_id = None
            if assignment.item:
                assignment.item.status = "INCOMING"

        self.db.delete(shelf)
        self.db.commit()

    def delete_drawer(self, drawer_id: str, force: bool = False) -> None:
        drawer = self.repo.find_drawer(drawer_id=drawer_id)
        if not drawer:
            raise api_error(404, "STORAGE_DRAWER_NOT_FOUND", "Drawer not found.")

        bins = [bin_entry for bin_entry in self.repo.list_bins() if bin_entry.drawer_id and str(bin_entry.drawer_id) == drawer_id]
        bin_ids = {str(bin_entry.id) for bin_entry in bins}
        assignments = [
            assignment
            for assignment in self.repo.list_assignments()
            if str(assignment.drawer_id) == drawer_id or (assignment.bin_id and str(assignment.bin_id) in bin_ids)
        ]

        if assignments:
            raise api_error(
                409,
                "STORAGE_DRAWER_DELETE_BLOCKED",
                "Drawer cannot be deleted because items are still assigned to this structure.",
            )

        if bins and not force:
            raise api_error(
                409,
                "STORAGE_DRAWER_DELETE_CONFIRM_REQUIRED",
                "Drawer contains bins. Confirm deletion again to remove the full structure.",
                {"bin_count": len(bins)},
            )

        self.db.delete(drawer)
        self.db.commit()

    def adjust_bin_count(
        self,
        *,
        target_count: int,
        shelf_id: str | None = None,
        drawer_id: str | None = None,
        code_prefix: str | None = "",
    ) -> list[StorageBin]:
        if target_count < 0:
            raise api_error(400, "STORAGE_BIN_COUNT_INVALID", "Target bin count must be zero or greater.")
        if not shelf_id and not drawer_id:
            raise api_error(400, "STORAGE_BIN_INVALID", "Bin count adjustment requires a shelf_id and/or drawer_id.")
        if shelf_id and not self.repo.find_shelf(shelf_id=shelf_id):
            raise api_error(404, "STORAGE_SHELF_NOT_FOUND", "Shelf not found.")
        if drawer_id and not self.repo.find_drawer(drawer_id=drawer_id):
            raise api_error(404, "STORAGE_DRAWER_NOT_FOUND", "Drawer not found.")

        prefix = (code_prefix or "").strip()
        bins = sorted(self._list_bins_for_scope(shelf_id=shelf_id, drawer_id=drawer_id), key=lambda bin_entry: (bin_entry.code, bin_entry.created_at, bin_entry.id))
        current_count = len(bins)

        if target_count > current_count:
            existing_codes = {bin_entry.code for bin_entry in bins}
            next_index = 1
            while len(bins) < target_count:
                while f"{prefix}{next_index}" in existing_codes:
                    next_index += 1
                code = f"{prefix}{next_index}"
                bin_entry = StorageBin(shelf_id=shelf_id, drawer_id=drawer_id, code=code)
                self.db.add(bin_entry)
                self.db.flush()
                bins.append(bin_entry)
                existing_codes.add(code)
                next_index += 1
            if current_count == 0 and drawer_id and bins:
                first_bin = sorted(bins, key=lambda bin_entry: (int(bin_entry.code) if str(bin_entry.code).isdigit() else 10_000, str(bin_entry.code)))[0]
                for assignment in self.repo.list_assignments():
                    if assignment.drawer_id and str(assignment.drawer_id) == drawer_id and assignment.bin_id is None:
                        assignment.bin_id = first_bin.id
                        if assignment.item:
                            assignment.item.status = "STORED"
        elif target_count < current_count:
            remove_count = current_count - target_count
            bins_to_remove = list(reversed(bins))[:remove_count]
            assignments = self.repo.list_assignments()
            remove_ids = {str(bin_entry.id) for bin_entry in bins_to_remove}
            for assignment in assignments:
                if assignment.bin_id and str(assignment.bin_id) in remove_ids:
                    assignment.shelf_id = None
                    assignment.drawer_id = None
                    assignment.bin_id = None
                    if assignment.item:
                        assignment.item.status = "INCOMING"
            for bin_entry in bins_to_remove:
                self.db.delete(bin_entry)
            self.db.flush()
            bins = sorted(self._list_bins_for_scope(shelf_id=shelf_id, drawer_id=drawer_id), key=lambda bin_entry: (bin_entry.code, bin_entry.created_at, bin_entry.id))

        self.db.commit()
        return bins

    def _list_bins_for_scope(self, *, shelf_id: str | None = None, drawer_id: str | None = None) -> list[StorageBin]:
        bins = self.repo.list_bins()
        if drawer_id:
            return [bin_entry for bin_entry in bins if str(bin_entry.drawer_id) == drawer_id]
        if shelf_id:
            return [bin_entry for bin_entry in bins if str(bin_entry.shelf_id) == shelf_id and bin_entry.drawer_id is None]
        return []

    def ensure_storage_path(
        self,
        *,
        location_name: str | None = None,
        location_code: str | None = None,
        shelf_code: str | None = None,
        drawer_code: str | None = None,
        bin_code: str | None = None,
    ) -> dict[str, str | None]:
        location = None
        shelf = None
        drawer = None
        bin_entry = None
        if location_name or location_code:
            location = self.repo.find_location(code=location_code, name=location_name)
            if not location:
                location = StorageLocation(name=location_name or location_code or "Location", code=location_code)
                self.db.add(location)
                self.db.flush()
        if shelf_code:
            if not location:
                raise api_error(400, "STORAGE_PATH_INVALID", "Shelf requires a location.")
            shelf = self.repo.find_shelf(location_id=str(location.id), code=shelf_code)
            if not shelf:
                shelf = StorageShelf(location_id=str(location.id), code=shelf_code)
                self.db.add(shelf)
                self.db.flush()
        if drawer_code:
            if not shelf:
                raise api_error(400, "STORAGE_PATH_INVALID", "Drawer requires a shelf.")
            drawer = self.repo.find_drawer(shelf_id=str(shelf.id), code=drawer_code)
            if not drawer:
                drawer = StorageDrawer(shelf_id=str(shelf.id), code=drawer_code)
                self.db.add(drawer)
                self.db.flush()
        if bin_code:
            if not shelf and not drawer:
                raise api_error(400, "STORAGE_PATH_INVALID", "Bin requires a shelf or drawer.")
            bin_entry = self.repo.find_bin(
                drawer_id=str(drawer.id) if drawer else None,
                shelf_id=str(shelf.id) if shelf else None,
                code=bin_code,
            )
            if not bin_entry:
                bin_entry = StorageBin(
                    shelf_id=str(shelf.id) if shelf else None,
                    drawer_id=str(drawer.id) if drawer else None,
                    code=bin_code,
                )
                self.db.add(bin_entry)
                self.db.flush()
        self.db.commit()
        return {
            "location_id": str(location.id) if location else None,
            "shelf_id": str(shelf.id) if shelf else None,
            "drawer_id": str(drawer.id) if drawer else None,
            "bin_id": str(bin_entry.id) if bin_entry else None,
        }
