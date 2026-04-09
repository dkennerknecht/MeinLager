import csv
from io import StringIO
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.errors import api_error
from app.integrations.file_storage import LocalFileStorage
from app.models.category import Category, ItemType
from app.models.import_export import ExportRun, ExportRunStatus, ExportRunType, ImportRun, ImportRunStatus, ImportRunType
from app.models.item import Item
from app.models.storage import ItemStorageAssignment, StorageDrawer, StorageShelf
from app.schemas.import_export import BrotherPtouchLabelExportRequest, BrotherPtouchLabelScope
from app.models.user import User
from app.services.item_service import ItemService
from app.services.reservation_service import ReservationService
from app.services.stock_service import StockService
from app.services.storage_service import StorageService


class ImportExportService:
    def __init__(self, db: Session, upload_root: str) -> None:
        self.db = db
        self.storage = LocalFileStorage(upload_root)
        self.item_service = ItemService(db)
        self.stock_service = StockService(db)
        self.reservation_service = ReservationService(db)
        self.storage_service = StorageService(db)

    async def validate_items_csv(self, upload: UploadFile, actor_user: User | None = None) -> tuple[ImportRun, dict]:
        file_name, relative_path = self.storage.save_bytes(
            "imports/items", upload.filename or "items.csv", await upload.read()
        )
        run = ImportRun(
            type=ImportRunType.CSV_ITEMS_IMPORT,
            status=ImportRunStatus.UPLOADED,
            original_file_name=upload.filename or file_name,
            stored_file_path=relative_path,
            created_by_user_id=actor_user.id if actor_user else None,
        )
        self.db.add(run)
        self.db.commit()
        self.db.refresh(run)
        validation = self._validate_run(run)
        run.status = ImportRunStatus.VALIDATED if validation["is_valid"] else ImportRunStatus.FAILED
        run.summary_json = validation["summary"] | {"issues": [issue.model_dump() for issue in validation["issues"]]}
        self.db.commit()
        return run, validation

    def apply_items_csv(self, run_id: str) -> ImportRun:
        run = self.db.get(ImportRun, run_id)
        if not run:
            raise api_error(404, "IMPORT_RUN_NOT_FOUND", "Import run not found.")
        validation = self._validate_run(run)
        if not validation["is_valid"]:
            raise api_error(409, "IMPORT_VALIDATION_FAILED", "Import run has validation errors.", validation["summary"])
        path = Path(self.storage.root / run.stored_file_path)
        with path.open() as handle:
            reader = csv.DictReader(handle)
            for row in reader:
                category = self.db.scalar(select(Category).where(Category.name == row["category"])) if row.get("category") else None
                item_type = self.db.scalar(select(ItemType).where(ItemType.name == row["item_type"])) if row.get("item_type") else None
                storage_ids = self.storage_service.ensure_storage_path(
                    location_name=row.get("location") or None,
                    shelf_code=row.get("shelf") or None,
                    drawer_code=row.get("drawer") or None,
                    bin_code=row.get("bin") or None,
                )
                self.item_service.create_item(
                    {
                        "name": row["name"],
                        "manufacturer": row.get("manufacturer") or None,
                        "description": row.get("description") or None,
                        "category_id": str(category.id) if category else None,
                        "item_type_id": str(item_type.id) if item_type else None,
                        "unit": row.get("unit") or "pcs",
                        "minimum_stock": float(row["minimum_stock"]) if row.get("minimum_stock") else None,
                        **storage_ids,
                    }
                )
        run.status = ImportRunStatus.APPLIED
        self.db.commit()
        self.db.refresh(run)
        return run

    def list_import_runs(self) -> list[ImportRun]:
        return list(self.db.scalars(select(ImportRun).order_by(ImportRun.created_at.desc())).all())

    def export_items_csv(self, actor_user: User | None = None) -> ExportRun:
        rows = []
        for item in self.item_service.list_items(limit=500, offset=0):
            current, reserved, available = self.item_service.get_item_stats(str(item.id))
            assignment = self.item_service.repo.get_assignment(str(item.id))
            rows.append(
                {
                    "id": str(item.id),
                    "name": item.name,
                    "manufacturer": item.manufacturer or "",
                    "category": item.category.name if item.category else "",
                    "item_type": item.item_type.name if item.item_type else "",
                    "unit": item.unit,
                    "minimum_stock": float(item.minimum_stock) if item.minimum_stock is not None else "",
                    "current_stock": float(current),
                    "reserved_stock": float(reserved),
                    "available_stock": float(available),
                    "location": assignment.location.code if assignment and assignment.location and assignment.location.code else "",
                    "shelf": assignment.shelf.code if assignment and assignment.shelf else "",
                    "drawer": assignment.drawer.code if assignment and assignment.drawer else "",
                    "bin": assignment.bin.code if assignment and assignment.bin else "",
                }
            )
        return self._write_export("exports/items", ExportRunType.CSV_ITEMS_EXPORT, rows, actor_user)

    def export_inventory_csv(self, session, actor_user: User | None = None) -> ExportRun:
        rows = [
            {
                "session": session.name,
                "item": row.item.name if row.item else str(row.item_id),
                "expected_stock": float(row.expected_stock) if row.expected_stock is not None else "",
                "counted_stock": float(row.counted_stock) if row.counted_stock is not None else "",
                "delta": float(row.delta) if row.delta is not None else "",
                "note": row.note or "",
                "status": row.status.value,
            }
            for row in session.rows
        ]
        return self._write_export("exports/inventory", ExportRunType.CSV_INVENTORY_EXPORT, rows, actor_user)

    def export_labels_csv(self, target_type: str, actor_user: User | None = None) -> ExportRun:
        rows: list[dict] = []
        if target_type == "ITEM":
            for item in self.item_service.list_items(limit=500, offset=0):
                assignment = self.item_service.repo.get_assignment(str(item.id))
                rows.append(
                    {
                        "label_type": "ITEM",
                        "entity_id": str(item.id),
                        "title": item.name,
                        "subtitle": item.manufacturer or "",
                        "storage_label": self._format_storage_label(assignment),
                        "qr_value": str(item.id),
                        "link_url": f"/items/{item.id}",
                    }
                )
        elif target_type == "SHELF":
            for shelf in self.db.scalars(select(StorageShelf).order_by(StorageShelf.code)).all():
                rows.append(
                    {
                        "label_type": "SHELF",
                        "entity_id": str(shelf.id),
                        "title": shelf.code,
                        "subtitle": self._format_shelf_subtitle(shelf),
                        "storage_label": self._format_shelf_label(shelf),
                        "qr_value": str(shelf.id),
                        "link_url": f"/storage/shelves/{shelf.id}",
                    }
                )
        elif target_type == "DRAWER":
            for drawer in self.db.scalars(select(StorageDrawer).order_by(StorageDrawer.code)).all():
                rows.append(
                    {
                        "label_type": "DRAWER",
                        "entity_id": str(drawer.id),
                        "title": drawer.code,
                        "subtitle": self._format_drawer_label(drawer),
                        "storage_label": self._format_drawer_label(drawer),
                        "qr_value": str(drawer.id),
                        "link_url": f"/storage/drawers/{drawer.id}",
                    }
                )
        else:
            raise api_error(400, "LABEL_EXPORT_INVALID_TARGET", "Unsupported label target type.")
        return self._write_export("exports/labels", ExportRunType.CSV_LABEL_EXPORT, rows, actor_user)

    def export_brother_ptouch_labels_csv(self, payload: BrotherPtouchLabelExportRequest, actor_user: User | None = None) -> ExportRun:
        web_origin = payload.web_origin.strip().rstrip("/")
        if not web_origin:
            raise api_error(400, "BROTHER_LABEL_WEB_ORIGIN_REQUIRED", "Web origin is required.")

        shelves, drawers = self._resolve_brother_ptouch_label_scope(payload)
        rows: list[dict] = []
        for shelf in shelves:
            rows.append(
                {
                    "Type": "Shelf",
                    "URL zum Drawer/Shelf": f"{web_origin}/storage/shelves/{shelf.id}",
                    "Shelf Code": shelf.code,
                    "Drawer Code": "",
                    "Label": shelf.label or f"Shelf-{shelf.code}",
                }
            )
        for drawer in drawers:
            shelf_code = drawer.shelf.code if drawer.shelf else ""
            drawer_code = f"{shelf_code}-{drawer.code}" if shelf_code else drawer.code
            rows.append(
                {
                    "Type": "Drawer",
                    "URL zum Drawer/Shelf": f"{web_origin}/storage/drawers/{drawer.id}",
                    "Shelf Code": shelf_code,
                    "Drawer Code": drawer_code,
                    "Label": f"Drawer-{drawer.code}",
                }
            )
        return self._write_export(
            "exports/labels",
            ExportRunType.CSV_LABEL_EXPORT,
            rows,
            actor_user,
            fieldnames=["Type", "URL zum Drawer/Shelf", "Shelf Code", "Drawer Code", "Label"],
            delimiter=";",
        )

    def _resolve_brother_ptouch_label_scope(self, payload: BrotherPtouchLabelExportRequest) -> tuple[list[StorageShelf], list[StorageDrawer]]:
        try:
            scope = BrotherPtouchLabelScope(payload.scope)
        except ValueError as exc:
            raise api_error(400, "BROTHER_LABEL_INVALID_SCOPE", "Unsupported Brother P-touch label export scope.") from exc

        if scope != BrotherPtouchLabelScope.ALL and not (payload.location_ids or payload.shelf_ids or payload.drawer_ids):
            raise api_error(400, "BROTHER_LABEL_SELECTION_REQUIRED", "A selection is required for this label export scope.")

        shelf_stmt = select(StorageShelf).options(selectinload(StorageShelf.location))
        drawer_stmt = select(StorageDrawer).options(selectinload(StorageDrawer.shelf).selectinload(StorageShelf.location))

        if scope == BrotherPtouchLabelScope.ALL:
            shelves = list(self.db.scalars(shelf_stmt).all())
            drawers = list(self.db.scalars(drawer_stmt).all())
        elif scope == BrotherPtouchLabelScope.LOCATIONS:
            location_ids = list(dict.fromkeys(payload.location_ids))
            shelves = list(self.db.scalars(shelf_stmt.where(StorageShelf.location_id.in_(location_ids))).all())
            drawers = list(
                self.db.scalars(
                    drawer_stmt.join(StorageShelf, StorageDrawer.shelf_id == StorageShelf.id).where(StorageShelf.location_id.in_(location_ids))
                ).all()
            )
        elif scope == BrotherPtouchLabelScope.SHELVES:
            shelf_ids = list(dict.fromkeys(payload.shelf_ids))
            shelves = list(self.db.scalars(shelf_stmt.where(StorageShelf.id.in_(shelf_ids))).all())
            drawers = list(self.db.scalars(drawer_stmt.where(StorageDrawer.shelf_id.in_(shelf_ids))).all())
        elif scope == BrotherPtouchLabelScope.DRAWERS:
            drawer_ids = list(dict.fromkeys(payload.drawer_ids))
            shelves = []
            drawers = list(self.db.scalars(drawer_stmt.where(StorageDrawer.id.in_(drawer_ids))).all())

        return self._sort_shelves(shelves), self._sort_drawers(drawers)

    def _sort_shelves(self, shelves: list[StorageShelf]) -> list[StorageShelf]:
        return sorted(
            shelves,
            key=lambda shelf: (
                (shelf.location.code or shelf.location.name or "") if shelf.location else "",
                shelf.code or "",
            ),
        )

    def _sort_drawers(self, drawers: list[StorageDrawer]) -> list[StorageDrawer]:
        return sorted(
            drawers,
            key=lambda drawer: (
                (drawer.shelf.location.code or drawer.shelf.location.name or "") if drawer.shelf and drawer.shelf.location else "",
                drawer.shelf.code if drawer.shelf else "",
                self._natural_code_sort_key(drawer.code or ""),
            ),
        )

    def _natural_code_sort_key(self, value: str) -> tuple[int, str]:
        return (int(value), value) if value.isdigit() else (10**9, value)

    def _write_export(
        self,
        subdir: str,
        run_type: ExportRunType,
        rows: list[dict],
        actor_user: User | None,
        fieldnames: list[str] | None = None,
        delimiter: str = ",",
    ) -> ExportRun:
        output = StringIO()
        export_fieldnames = fieldnames or (list(rows[0].keys()) if rows else None)
        if export_fieldnames:
            writer = csv.DictWriter(output, fieldnames=export_fieldnames, delimiter=delimiter)
            writer.writeheader()
            writer.writerows(rows)
        file_name, relative_path = self.storage.save_bytes(subdir, f"{run_type.value.lower()}.csv", output.getvalue().encode())
        run = ExportRun(
            type=run_type,
            status=ExportRunStatus.READY,
            stored_file_path=relative_path,
            summary_json={"rows": len(rows)},
            created_by_user_id=actor_user.id if actor_user else None,
        )
        self.db.add(run)
        self.db.commit()
        self.db.refresh(run)
        return run

    def _validate_run(self, run: ImportRun) -> dict:
        path = Path(self.storage.root / run.stored_file_path)
        issues = []
        with path.open() as handle:
            reader = csv.DictReader(handle)
            rows = list(reader)
        required = ["name"]
        seen_keys: set[tuple[str, str]] = set()
        for index, row in enumerate(rows, start=2):
            for field in required:
                if not row.get(field):
                    issues.append({"row": index, "field": field, "message": "Missing required value."})
            if row.get("category"):
                category = self.db.scalar(select(Category).where(Category.name == row["category"]))
                if not category:
                    issues.append({"row": index, "field": "category", "message": "Unknown category."})
            if row.get("item_type"):
                item_type = self.db.scalar(select(ItemType).where(ItemType.name == row["item_type"]))
                if not item_type:
                    issues.append({"row": index, "field": "item_type", "message": "Unknown item type."})
            if row.get("shelf") and not row.get("location"):
                issues.append({"row": index, "field": "shelf", "message": "Shelf requires a location."})
            if row.get("drawer") and not row.get("shelf"):
                issues.append({"row": index, "field": "drawer", "message": "Drawer requires a shelf."})
            if row.get("bin") and not (row.get("shelf") or row.get("drawer")):
                issues.append({"row": index, "field": "bin", "message": "Bin requires a shelf or drawer."})
            dedupe_key = ((row.get("name") or "").strip().lower(), (row.get("manufacturer") or "").strip().lower())
            if dedupe_key in seen_keys:
                issues.append({"row": index, "field": "name", "message": "Duplicate item row."})
            seen_keys.add(dedupe_key)
        return {
            "is_valid": not issues,
            "summary": {"rows": len(rows), "issue_count": len(issues)},
            "issues": [SimpleIssue(**issue) for issue in issues],
        }

    def _format_storage_label(self, assignment: ItemStorageAssignment | None) -> str:
        if not assignment:
            return ""
        parts = [
            assignment.location.code if assignment.location and assignment.location.code else None,
            assignment.shelf.code if assignment.shelf else None,
            assignment.drawer.code if assignment.drawer else None,
            assignment.bin.code if assignment.bin else None,
        ]
        return " / ".join(part for part in parts if part)

    def _format_shelf_subtitle(self, shelf: StorageShelf) -> str:
        return shelf.label or ""

    def _format_shelf_label(self, shelf: StorageShelf) -> str:
        parts = [
            shelf.location.code if shelf.location and shelf.location.code else None,
            shelf.code,
            shelf.label if shelf.label and shelf.label != shelf.code else None,
        ]
        return " / ".join(part for part in parts if part)

    def _format_drawer_label(self, drawer: StorageDrawer) -> str:
        parts = [
            drawer.shelf.location.code if drawer.shelf and drawer.shelf.location and drawer.shelf.location.code else None,
            drawer.shelf.code if drawer.shelf else None,
            drawer.code,
        ]
        return " / ".join(part for part in parts if part)


class SimpleIssue:
    def __init__(self, row: int, field: str, message: str):
        self.row = row
        self.field = field
        self.message = message

    def model_dump(self) -> dict:
        return {"row": self.row, "field": self.field, "message": self.message}
