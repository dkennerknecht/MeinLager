from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_role
from app.schemas.ai import AiCountRunResponse
from app.schemas.items import ItemCreate, ItemDetailResponse, ItemImageResponse, ItemListItem, ItemUpdate
from app.schemas.reservations import ReservationCreate, ReservationResponse
from app.schemas.stock import StockMovementCreate, StockMovementResponse
from app.schemas.technical_fields import TechnicalFieldValueResponse, TechnicalFieldValueUpsert
from app.services.ai_count_service import AiCountService
from app.services.file_service import FileService
from app.services.item_service import ItemService
from app.services.reservation_service import ReservationService
from app.services.stock_service import StockService
from app.services.technical_field_service import TechnicalFieldService

router = APIRouter(prefix="/api/v1/items", tags=["items"])


def _attribute_value_to_schema(attribute, value, missing: bool) -> TechnicalFieldValueResponse:
    return TechnicalFieldValueResponse(
        attribute_id=str(attribute.id),
        key=attribute.key,
        label=attribute.label,
        data_type=attribute.data_type,
        required=attribute.required,
        value_text=getattr(value, "value_text", None),
        value_number=float(value.value_number) if getattr(value, "value_number", None) is not None else None,
        value_boolean=getattr(value, "value_boolean", None),
        value_date=getattr(value, "value_date", None),
        value_json=getattr(value, "value_json", None),
        is_missing_required=missing,
    )


def _item_to_list_schema(service: ItemService, item) -> ItemListItem:
    current, reserved, available = service.get_item_stats(str(item.id))
    assignment = service.repo.get_assignment(str(item.id))
    _, _, missing = TechnicalFieldService(service.db).resolve_fields_for_item(str(item.id))
    return ItemListItem(
        id=str(item.id),
        name=item.name,
        manufacturer=item.manufacturer,
        description=item.description,
        unit=item.unit,
        minimum_stock=float(item.minimum_stock) if item.minimum_stock is not None else None,
        category_id=str(item.category_id) if item.category_id else None,
        item_type_id=str(item.item_type_id) if item.item_type_id else None,
        current_stock=float(current),
        reserved_stock=float(reserved),
        available_stock=float(available),
        storage={
            "location": {"id": str(assignment.location.id), "code": assignment.location.code, "name": assignment.location.name} if assignment and assignment.location else None,
            "shelf": {"id": str(assignment.shelf.id), "code": assignment.shelf.code, "label": assignment.shelf.code} if assignment and assignment.shelf else None,
            "drawer": {"id": str(assignment.drawer.id), "code": assignment.drawer.code, "label": assignment.drawer.label} if assignment and assignment.drawer else None,
            "bin": {"id": str(assignment.bin.id), "code": assignment.bin.code, "label": assignment.bin.label} if assignment and assignment.bin else None,
        } if assignment else None,
        missing_required_attributes=missing,
    )


def _item_to_detail_schema(db: Session, item) -> ItemDetailResponse:
    item_service = ItemService(db)
    reservation_service = ReservationService(db)
    attributes, values, missing = TechnicalFieldService(db).resolve_fields_for_item(str(item.id))
    value_map = {str(value.attribute_id): value for value in values}
    assignment = item_service.repo.get_assignment(str(item.id))
    reservations = reservation_service.list_for_item(str(item.id))
    current, reserved, available = item_service.get_item_stats(str(item.id))
    return ItemDetailResponse(
        id=str(item.id),
        name=item.name,
        manufacturer=item.manufacturer,
        description=item.description,
        unit=item.unit,
        minimum_stock=float(item.minimum_stock) if item.minimum_stock is not None else None,
        category_id=str(item.category_id) if item.category_id else None,
        item_type_id=str(item.item_type_id) if item.item_type_id else None,
        current_stock=float(current),
        reserved_stock=float(reserved),
        available_stock=float(available),
        storage={
            "location": {"id": str(assignment.location.id), "code": assignment.location.code, "name": assignment.location.name} if assignment and assignment.location else None,
            "shelf": {"id": str(assignment.shelf.id), "code": assignment.shelf.code, "label": assignment.shelf.code} if assignment and assignment.shelf else None,
            "drawer": {"id": str(assignment.drawer.id), "code": assignment.drawer.code, "label": assignment.drawer.label} if assignment and assignment.drawer else None,
            "bin": {"id": str(assignment.bin.id), "code": assignment.bin.code, "label": assignment.bin.label} if assignment and assignment.bin else None,
        } if assignment else None,
        reservations=[
            ReservationResponse(
                id=str(r.id),
                item_id=str(r.item_id),
                quantity=float(r.quantity),
                target_type=r.target_type,
                target_label=r.target_label,
                note=r.note,
                status=r.status,
            )
            for r in reservations
        ],
        attribute_values=[
            _attribute_value_to_schema(attribute, value_map.get(str(attribute.id)), attribute.key in missing)
            for attribute in attributes
        ],
        missing_required_attributes=missing,
        images=[
            ItemImageResponse(id=str(image.id), original_name=image.original_name, mime_type=image.mime_type, relative_path=image.relative_path)
            for image in item.images
        ],
    )


@router.get("", response_model=list[ItemListItem])
def list_items(
    q: str | None = None,
    category_id: str | None = None,
    manufacturer: str | None = None,
    limit: int = 50,
    offset: int = 0,
    db: Session = Depends(get_db),
    _=Depends(require_role("READ")),
):
    service = ItemService(db)
    return [_item_to_list_schema(service, item) for item in service.list_items(q, category_id, manufacturer, limit, offset)]


@router.post("", response_model=ItemDetailResponse)
def create_item(payload: ItemCreate, db: Session = Depends(get_db), _=Depends(require_role("WRITE"))):
    item = ItemService(db).create_item(payload.model_dump())
    return _item_to_detail_schema(db, item)


@router.get("/{item_id}", response_model=ItemDetailResponse)
def get_item(item_id: str, db: Session = Depends(get_db), _=Depends(require_role("READ"))):
    return _item_to_detail_schema(db, ItemService(db).get_item(item_id))


@router.patch("/{item_id}", response_model=ItemDetailResponse)
def update_item(item_id: str, payload: ItemUpdate, db: Session = Depends(get_db), _=Depends(require_role("WRITE"))):
    item = ItemService(db).update_item(item_id, payload.model_dump(exclude_unset=True))
    return _item_to_detail_schema(db, item)


@router.post("/{item_id}/movements", response_model=StockMovementResponse)
def create_movement(
    item_id: str,
    payload: StockMovementCreate,
    db: Session = Depends(get_db),
    user=Depends(require_role("WRITE")),
):
    movement = StockService(db).create_movement(item_id, payload.quantity, payload.movement_type, payload.reason, payload.note, user)
    return StockMovementResponse(
        id=str(movement.id),
        item_id=str(movement.item_id),
        quantity=float(movement.quantity),
        movement_type=movement.movement_type,
        reason=movement.reason,
        note=movement.note,
    )


@router.post("/{item_id}/images", response_model=ItemImageResponse)
async def upload_item_image(
    item_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    _=Depends(require_role("WRITE")),
):
    image = await FileService(db).save_item_image(item_id, file)
    return ItemImageResponse(id=str(image.id), original_name=image.original_name, mime_type=image.mime_type, relative_path=image.relative_path)


@router.get("/{item_id}/attributes", response_model=list[TechnicalFieldValueResponse])
def get_item_attributes(item_id: str, db: Session = Depends(get_db), _=Depends(require_role("READ"))):
    attributes, values, missing = TechnicalFieldService(db).resolve_fields_for_item(item_id)
    value_map = {str(value.attribute_id): value for value in values}
    return [_attribute_value_to_schema(attribute, value_map.get(str(attribute.id)), attribute.key in missing) for attribute in attributes]


@router.put("/{item_id}/attributes", response_model=list[TechnicalFieldValueResponse])
def put_item_attributes(
    item_id: str,
    payload: list[TechnicalFieldValueUpsert],
    db: Session = Depends(get_db),
    _=Depends(require_role("WRITE")),
):
    service = TechnicalFieldService(db)
    values = service.upsert_item_values(item_id, [entry.model_dump() for entry in payload])
    attributes, _, missing = service.resolve_fields_for_item(item_id)
    value_map = {str(value.attribute_id): value for value in values}
    return [_attribute_value_to_schema(attribute, value_map.get(str(attribute.id)), attribute.key in missing) for attribute in attributes]


@router.post("/{item_id}/ai-count", response_model=AiCountRunResponse)
async def count_item_from_image(
    item_id: str,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user=Depends(require_role("WRITE")),
):
    run = await AiCountService(db).count_from_image(file, actor_user=user, item_id=item_id)
    return AiCountRunResponse(id=str(run.id), status=run.status, result_count=run.result_count, confidence=run.confidence)


@router.get("/{item_id}/reservations", response_model=list[ReservationResponse])
def list_item_reservations(item_id: str, db: Session = Depends(get_db), _=Depends(require_role("READ"))):
    return [
        ReservationResponse(
            id=str(r.id),
            item_id=str(r.item_id),
            quantity=float(r.quantity),
            target_type=r.target_type,
            target_label=r.target_label,
            note=r.note,
            status=r.status,
        )
        for r in ReservationService(db).list_for_item(item_id)
    ]


@router.post("/{item_id}/reservations", response_model=ReservationResponse)
def create_item_reservation(
    item_id: str,
    payload: ReservationCreate,
    db: Session = Depends(get_db),
    user=Depends(require_role("WRITE")),
):
    reservation = ReservationService(db).create_reservation(
        item_id=item_id,
        quantity=payload.quantity,
        target_type=payload.target_type,
        target_label=payload.target_label,
        note=payload.note,
        actor_user=user,
        force=payload.force,
    )
    return ReservationResponse(
        id=str(reservation.id),
        item_id=str(reservation.item_id),
        quantity=float(reservation.quantity),
        target_type=reservation.target_type,
        target_label=reservation.target_label,
        note=reservation.note,
        status=reservation.status,
    )
