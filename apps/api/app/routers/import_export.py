from fastapi import APIRouter, Depends, File, UploadFile
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.import_export import BrotherPtouchLabelExportRequest, CsvValidationIssue, CsvValidationResult, ExportRunResponse, ImportRunResponse
from app.services.import_export_service import ImportExportService
from app.services.inventory_service import InventoryService

router = APIRouter(prefix="/api/v1", tags=["import-export"])


class LabelExportRequest(BaseModel):
    target_type: str


@router.post("/import/items/csv", response_model=ImportRunResponse)
async def upload_items_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    run, _ = await ImportExportService(db, settings.upload_dir).validate_items_csv(file, user)
    return ImportRunResponse(
        id=str(run.id),
        type=run.type,
        status=run.status,
        original_file_name=run.original_file_name,
        stored_file_path=run.stored_file_path,
        summary_json=run.summary_json,
    )


@router.post("/import/items/csv/validate", response_model=CsvValidationResult)
async def validate_items_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    _, validation = await ImportExportService(db, settings.upload_dir).validate_items_csv(file, user)
    return CsvValidationResult(
        is_valid=validation["is_valid"],
        issues=[CsvValidationIssue(**issue.model_dump()) for issue in validation["issues"]],
        summary=validation["summary"],
    )


@router.post("/import/items/csv/apply/{run_id}", response_model=ImportRunResponse)
def apply_items_csv(run_id: str, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    run = ImportExportService(db, settings.upload_dir).apply_items_csv(run_id)
    return ImportRunResponse(
        id=str(run.id),
        type=run.type,
        status=run.status,
        original_file_name=run.original_file_name,
        stored_file_path=run.stored_file_path,
        summary_json=run.summary_json,
    )


@router.get("/import/runs", response_model=list[ImportRunResponse])
def list_import_runs(db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return [
        ImportRunResponse(
            id=str(run.id),
            type=run.type,
            status=run.status,
            original_file_name=run.original_file_name,
            stored_file_path=run.stored_file_path,
            summary_json=run.summary_json,
        )
        for run in ImportExportService(db, settings.upload_dir).list_import_runs()
    ]


@router.post("/export/items/csv", response_model=ExportRunResponse)
def export_items_csv(db: Session = Depends(get_db), user=Depends(require_role("VIEWER"))):
    run = ImportExportService(db, settings.upload_dir).export_items_csv(user)
    return ExportRunResponse(id=str(run.id), type=run.type, status=run.status, stored_file_path=run.stored_file_path, summary_json=run.summary_json)


@router.post("/export/inventory/{session_id}/csv", response_model=ExportRunResponse)
def export_inventory_csv(session_id: str, db: Session = Depends(get_db), user=Depends(require_role("VIEWER"))):
    session = InventoryService(db).get_session(session_id)
    run = ImportExportService(db, settings.upload_dir).export_inventory_csv(session, user)
    return ExportRunResponse(id=str(run.id), type=run.type, status=run.status, stored_file_path=run.stored_file_path, summary_json=run.summary_json)


@router.post("/export/labels/csv", response_model=ExportRunResponse)
def export_labels_csv(payload: LabelExportRequest, db: Session = Depends(get_db), user=Depends(require_role("VIEWER"))):
    run = ImportExportService(db, settings.upload_dir).export_labels_csv(payload.target_type, user)
    return ExportRunResponse(id=str(run.id), type=run.type, status=run.status, stored_file_path=run.stored_file_path, summary_json=run.summary_json)


@router.post("/export/labels/brother-p-touch/csv", response_model=ExportRunResponse)
def export_brother_ptouch_labels_csv(payload: BrotherPtouchLabelExportRequest, db: Session = Depends(get_db), user=Depends(require_role("VIEWER"))):
    run = ImportExportService(db, settings.upload_dir).export_brother_ptouch_labels_csv(payload, user)
    return ExportRunResponse(id=str(run.id), type=run.type, status=run.status, stored_file_path=run.stored_file_path, summary_json=run.summary_json)
