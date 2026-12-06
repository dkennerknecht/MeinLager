from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.ai import AiCountConfirmation, AiCountRunResponse
from app.schemas.inventory import (
    InventoryFinalizeResponse,
    InventorySessionCreate,
    InventorySessionResponse,
    InventorySessionRowCreate,
    InventorySessionRowResponse,
    InventorySessionRowUpdate,
)
from app.services.ai_count_service import AiCountService
from app.services.inventory_service import InventoryService

router = APIRouter(prefix="/api/v1/inventory", tags=["inventory"])


def _row_to_schema(row) -> InventorySessionRowResponse:
    return InventorySessionRowResponse(
        id=str(row.id),
        item_id=str(row.item_id),
        item_name=row.item.name if row.item else str(row.item_id),
        expected_stock=float(row.expected_stock) if row.expected_stock is not None else None,
        counted_stock=float(row.counted_stock) if row.counted_stock is not None else None,
        delta=float(row.delta) if row.delta is not None else None,
        note=row.note,
        status=row.status,
    )


def _session_to_schema(session) -> InventorySessionResponse:
    return InventorySessionResponse(
        id=str(session.id),
        name=session.name,
        status=session.status,
        scope_type=session.scope_type,
        scope_ref_id=session.scope_ref_id,
        rows=[_row_to_schema(row) for row in session.rows],
    )


@router.get("/sessions", response_model=list[InventorySessionResponse])
def list_sessions(db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return [_session_to_schema(session) for session in InventoryService(db).list_sessions()]


@router.post("/sessions", response_model=InventorySessionResponse)
def create_session(payload: InventorySessionCreate, db: Session = Depends(get_db), user=Depends(require_role("EDITOR"))):
    session = InventoryService(db).create_session(payload.name, payload.scope_type, payload.scope_ref_id, user)
    return _session_to_schema(session)


@router.get("/sessions/{session_id}", response_model=InventorySessionResponse)
def get_session(session_id: str, db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return _session_to_schema(InventoryService(db).get_session(session_id))


@router.post("/sessions/{session_id}/rows", response_model=InventorySessionResponse)
def add_rows(
    session_id: str,
    payload: list[InventorySessionRowCreate],
    db: Session = Depends(get_db),
    _=Depends(require_role("EDITOR")),
):
    session = InventoryService(db).add_rows(session_id, [entry.model_dump() for entry in payload])
    return _session_to_schema(session)


@router.patch("/rows/{row_id}", response_model=InventorySessionRowResponse)
def update_row(
    row_id: str,
    payload: InventorySessionRowUpdate,
    db: Session = Depends(get_db),
    _=Depends(require_role("EDITOR")),
):
    row = InventoryService(db).update_row(row_id, payload.model_dump(exclude_unset=True))
    return _row_to_schema(row)


@router.post("/sessions/{session_id}/finalize", response_model=InventoryFinalizeResponse)
def finalize_session(session_id: str, db: Session = Depends(get_db), user=Depends(require_role("EDITOR"))):
    return InventoryFinalizeResponse(**InventoryService(db).finalize_session(session_id, user))


@router.post("/rows/{row_id}/ai-count", response_model=AiCountRunResponse)
def inventory_row_ai_count(
    row_id: str,
    file: UploadFile = File(...),
    provider: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    service = AiCountService(db)
    run = service.count_from_image(file, actor_user=user, inventory_row_id=row_id, provider_override=provider)
    return AiCountRunResponse(**service.serialize_run(run))


@router.post("/rows/{row_id}/ai-count-runs/{run_id}/apply", response_model=InventorySessionRowResponse)
def apply_inventory_row_ai_count(
    row_id: str,
    run_id: str,
    confirmation: AiCountConfirmation,
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    row = AiCountService(db).apply_inventory_row_count_run(
        row_id=row_id, run_id=run_id, actor_user=user, checked_count=confirmation.checked_count,
    )
    return _row_to_schema(row)
