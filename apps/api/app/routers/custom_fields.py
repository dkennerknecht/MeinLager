from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.custom_fields import CustomFieldCreate, CustomFieldResponse, CustomFieldUpdate
from app.services.custom_field_service import CustomFieldService

router = APIRouter(prefix="/api/v1/custom-fields", tags=["custom-fields"])


def _to_schema(field) -> CustomFieldResponse:
    return CustomFieldResponse(
        id=str(field.id),
        key=field.key,
        label=field.label,
        data_type=field.data_type,
        scope_type=field.scope_type,
        required=field.required,
        is_catalog_backed=field.is_catalog_backed,
    )


@router.get("", response_model=list[CustomFieldResponse])
def list_custom_fields(db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return [_to_schema(field) for field in CustomFieldService(db).list_fields()]


@router.post("", response_model=CustomFieldResponse)
def create_custom_field(payload: CustomFieldCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    return _to_schema(CustomFieldService(db).create_field(payload.model_dump()))


@router.patch("/{field_id}", response_model=CustomFieldResponse)
def update_custom_field(field_id: str, payload: CustomFieldUpdate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    return _to_schema(CustomFieldService(db).update_field(field_id, payload.model_dump(exclude_unset=True)))
