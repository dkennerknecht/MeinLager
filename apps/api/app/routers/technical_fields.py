from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.technical_fields import (
    ItemAttributeDefinitionCreate,
    TechnicalFieldAssignmentCreate,
    TechnicalFieldCreate,
    TechnicalFieldResponse,
    TechnicalFieldUpdate,
    TechnicalFieldSetCreate,
    TechnicalFieldSetResponse,
)
from app.services.technical_field_service import TechnicalFieldService

router = APIRouter(prefix="/api/v1", tags=["technical-fields"])


def _attribute_schema(attribute) -> TechnicalFieldResponse:
    return TechnicalFieldResponse(
        id=str(attribute.id),
        key=attribute.key,
        label=attribute.label,
        data_type=attribute.data_type,
        unit=attribute.unit,
        required=attribute.required,
        position=attribute.position,
        help_text=attribute.help_text,
        suggestion_catalog_id=str(attribute.suggestion_catalog_id) if attribute.suggestion_catalog_id else None,
    )


def _field_set_schema(field_set) -> TechnicalFieldSetResponse:
    return TechnicalFieldSetResponse(
        id=str(field_set.id),
        name=field_set.name,
        description=field_set.description,
        attributes=[_attribute_schema(attribute) for attribute in sorted(field_set.attributes, key=lambda a: a.position)],
    )


@router.get("/attribute-sets", response_model=list[TechnicalFieldSetResponse])
def list_attribute_sets(db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return [_field_set_schema(field_set) for field_set in TechnicalFieldService(db).repo.list_sets()]


@router.post("/attribute-sets", response_model=TechnicalFieldSetResponse)
def create_attribute_set(payload: TechnicalFieldSetCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    field_set = TechnicalFieldService(db).create_field_set(payload.name, payload.description, [entry.model_dump() for entry in payload.attributes])
    return _field_set_schema(field_set)


@router.get("/attribute-sets/{set_id}", response_model=TechnicalFieldSetResponse)
def get_attribute_set(set_id: str, db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return _field_set_schema(TechnicalFieldService(db).repo.get_set(set_id))


@router.patch("/attribute-sets/{set_id}", response_model=TechnicalFieldSetResponse)
def patch_attribute_set(set_id: str, payload: TechnicalFieldSetCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    field_set = TechnicalFieldService(db).update_field_set(set_id, payload.name, payload.description)
    return _field_set_schema(field_set)


@router.post("/attribute-sets/{set_id}/attributes", response_model=TechnicalFieldResponse)
def add_attribute(set_id: str, payload: TechnicalFieldCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    attribute = TechnicalFieldService(db).add_attribute(set_id, payload.model_dump())
    return _attribute_schema(attribute)


@router.post("/attribute-sets/{set_id}/assignments")
def assign_attribute_set(
    set_id: str,
    payload: TechnicalFieldAssignmentCreate,
    db: Session = Depends(get_db),
    _=Depends(require_role("ADMINISTRATOR")),
):
    assignment = TechnicalFieldService(db).assign_field_set(set_id, payload.category_id, payload.item_type_id, payload.position)
    return {"id": str(assignment.id)}


@router.patch("/attributes/{attribute_id}", response_model=TechnicalFieldResponse)
def patch_attribute(attribute_id: str, payload: TechnicalFieldUpdate, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    attribute = TechnicalFieldService(db).update_attribute(attribute_id, payload.model_dump(exclude_unset=True))
    return _attribute_schema(attribute)


@router.post("/items/{item_id}/attributes/definitions", response_model=TechnicalFieldResponse)
def create_attribute_from_item_context(
    item_id: str,
    payload: ItemAttributeDefinitionCreate,
    db: Session = Depends(get_db),
    _=Depends(require_role("ADMINISTRATOR")),
):
    attribute = TechnicalFieldService(db).create_attribute_from_item_context(
        item_id,
        payload.attribute_set_id,
        payload.model_dump(exclude={"attribute_set_id"}),
    )
    return _attribute_schema(attribute)
