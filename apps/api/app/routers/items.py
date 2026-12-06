from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.ai import AiCountConfirmation, AiCountRunResponse
from app.schemas.items import (
    ItemAiCountApplyResponse,
    ItemBulkDelete,
    ItemBulkUpdate,
    ItemCreate,
    ItemDashboardSummary,
    ItemDetailResponse,
    ItemHistoryEntryResponse,
    ItemImageOrderUpdate,
    ItemImageResponse,
    ItemListItem,
    ItemPage,
    ItemQuickFilter,
    ItemUpdate,
)
from app.schemas.reservations import ReservationCreate, ReservationResponse
from app.schemas.stock import StockMovementCreate, StockMovementResponse
from app.schemas.technical_fields import TechnicalFieldValueResponse, TechnicalFieldValueUpsert
from app.services.ai_count_service import AiCountService
from app.services.file_service import FileService
from app.services.item_history_service import ItemHistoryService
from app.services.item_service import ItemListEntry, ItemService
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


def _item_to_list_schema(entry: ItemListEntry) -> ItemListItem:
    item, assignment, title_image = entry.item, entry.assignment, entry.title_image
    return ItemListItem(
        id=str(item.id),
        name=item.name,
        article_number=item.article_number,
        manufacturer=item.manufacturer,
        description=item.description,
        title_image_url=title_image.display_url if title_image else None,
        status=item.status,
        unit=item.unit,
        minimum_stock=float(item.minimum_stock) if item.minimum_stock is not None else None,
        category_id=str(item.category_id) if item.category_id else None,
        item_type_id=str(item.item_type_id) if item.item_type_id else None,
        current_stock=float(entry.current),
        reserved_stock=float(entry.reserved),
        available_stock=float(entry.current - entry.reserved),
        storage={
            "location": {"id": str(assignment.location.id), "code": assignment.location.code, "name": assignment.location.name} if assignment and assignment.location else None,
            "shelf": {"id": str(assignment.shelf.id), "code": assignment.shelf.code, "label": assignment.shelf.label or assignment.shelf.code} if assignment and assignment.shelf else None,
            "drawer": {"id": str(assignment.drawer.id), "code": assignment.drawer.code, "label": assignment.drawer.code} if assignment and assignment.drawer else None,
            "bin": {"id": str(assignment.bin.id), "code": assignment.bin.code, "label": assignment.bin.code} if assignment and assignment.bin else None,
        } if assignment else None,
        missing_required_attributes=entry.missing,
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
        article_number=item.article_number,
        manufacturer=item.manufacturer,
        description=item.description,
        status=item.status,
        unit=item.unit,
        minimum_stock=float(item.minimum_stock) if item.minimum_stock is not None else None,
        category_id=str(item.category_id) if item.category_id else None,
        item_type_id=str(item.item_type_id) if item.item_type_id else None,
        current_stock=float(current),
        reserved_stock=float(reserved),
        available_stock=float(available),
        storage={
            "location": {"id": str(assignment.location.id), "code": assignment.location.code, "name": assignment.location.name} if assignment and assignment.location else None,
            "shelf": {"id": str(assignment.shelf.id), "code": assignment.shelf.code, "label": assignment.shelf.label or assignment.shelf.code} if assignment and assignment.shelf else None,
            "drawer": {"id": str(assignment.drawer.id), "code": assignment.drawer.code, "label": assignment.drawer.code} if assignment and assignment.drawer else None,
            "bin": {"id": str(assignment.bin.id), "code": assignment.bin.code, "label": assignment.bin.code} if assignment and assignment.bin else None,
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
            ItemImageResponse(
                id=str(image.id), original_name=image.original_name, mime_type=image.mime_type,
                relative_path=image.relative_path, position=image.position, display_url=image.display_url,
            )
            for image in item.images
        ],
    )


@router.get("", response_model=list[ItemListItem])
def list_items(
    q: str | None = None,
    category_id: str | None = None,
    manufacturer: str | None = None,
    limit: int = Query(default=50, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _=Depends(require_role("VIEWER")),
):
    service = ItemService(db)
    items = service.list_items(q, category_id, manufacturer, limit, offset)
    return [_item_to_list_schema(entry) for entry in service.describe_items(items)]


@router.get("/page", response_model=ItemPage)
def list_item_page(
    q: str | None = None,
    category_id: str | None = None,
    manufacturer: str | None = None,
    filter: ItemQuickFilter | None = None,
    limit: int = Query(default=50, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    _=Depends(require_role("VIEWER")),
):
    entries, total = ItemService(db).list_item_page(q, category_id, manufacturer, filter, limit, offset)
    return ItemPage(items=[_item_to_list_schema(entry) for entry in entries], total=total, limit=limit, offset=offset)


@router.get("/dashboard-summary", response_model=ItemDashboardSummary)
def get_dashboard_summary(db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    service = ItemService(db)
    return ItemDashboardSummary(
        **service.dashboard_summary(),
        recent_items=[_item_to_list_schema(entry) for entry in service.recent_items()],
    )


@router.post("", response_model=ItemDetailResponse)
def create_item(payload: ItemCreate, db: Session = Depends(get_db), user=Depends(require_role("EDITOR"))):
    item = ItemService(db).create_item(payload.model_dump(), actor_user=user)
    return _item_to_detail_schema(db, item)


@router.post("/bulk/update", response_model=list[ItemDetailResponse])
def bulk_update_items(payload: ItemBulkUpdate, db: Session = Depends(get_db), user=Depends(require_role("EDITOR"))):
    items = ItemService(db).bulk_update_items(payload.item_ids, payload.model_dump(exclude={"item_ids"}, exclude_unset=True), actor_user=user)
    return [_item_to_detail_schema(db, item) for item in items]


@router.post("/bulk/delete")
def bulk_delete_items(payload: ItemBulkDelete, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    deleted_count = ItemService(db).bulk_delete_items(payload.item_ids)
    return {"count": deleted_count}


@router.get("/{item_id}", response_model=ItemDetailResponse)
def get_item(item_id: str, db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    return _item_to_detail_schema(db, ItemService(db).get_item(item_id))


@router.patch("/{item_id}", response_model=ItemDetailResponse)
def update_item(item_id: str, payload: ItemUpdate, db: Session = Depends(get_db), user=Depends(require_role("EDITOR"))):
    item = ItemService(db).update_item(item_id, payload.model_dump(exclude_unset=True), actor_user=user)
    return _item_to_detail_schema(db, item)


@router.post("/{item_id}/movements", response_model=StockMovementResponse)
def create_movement(
    item_id: str,
    payload: StockMovementCreate,
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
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


@router.post("/{item_id}/images", response_model=list[ItemImageResponse])
async def upload_item_images(
    item_id: str,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    file_service = FileService(db)
    file_service.validate_item_image_capacity(item_id, len(files))
    uploaded_images = [await file_service.save_item_image(item_id, file, actor_user=user) for file in files]
    return [
        ItemImageResponse(id=str(image.id), original_name=image.original_name, mime_type=image.mime_type, relative_path=image.relative_path, position=image.position)
        for image in uploaded_images
    ]


@router.patch("/{item_id}/images/order", response_model=list[ItemImageResponse])
def reorder_item_images(
    item_id: str,
    payload: ItemImageOrderUpdate,
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    images = FileService(db).reorder_item_images(item_id, payload.image_ids, actor_user=user)
    return [
        ItemImageResponse(id=str(image.id), original_name=image.original_name, mime_type=image.mime_type, relative_path=image.relative_path, position=image.position)
        for image in images
    ]


@router.get("/{item_id}/history", response_model=list[ItemHistoryEntryResponse])
def get_item_history(item_id: str, db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    ItemService(db).get_item(item_id)
    return [ItemHistoryEntryResponse(**entry) for entry in ItemHistoryService(db).list_history(item_id)]


@router.get("/{item_id}/attributes", response_model=list[TechnicalFieldValueResponse])
def get_item_attributes(item_id: str, db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
    attributes, values, missing = TechnicalFieldService(db).resolve_fields_for_item(item_id)
    value_map = {str(value.attribute_id): value for value in values}
    return [_attribute_value_to_schema(attribute, value_map.get(str(attribute.id)), attribute.key in missing) for attribute in attributes]


@router.put("/{item_id}/attributes", response_model=list[TechnicalFieldValueResponse])
def put_item_attributes(
    item_id: str,
    payload: list[TechnicalFieldValueUpsert],
    db: Session = Depends(get_db),
    _=Depends(require_role("EDITOR")),
):
    service = TechnicalFieldService(db)
    values = service.upsert_item_values(item_id, [entry.model_dump() for entry in payload])
    attributes, _, missing = service.resolve_fields_for_item(item_id)
    value_map = {str(value.attribute_id): value for value in values}
    return [_attribute_value_to_schema(attribute, value_map.get(str(attribute.id)), attribute.key in missing) for attribute in attributes]


@router.post("/{item_id}/ai-count", response_model=AiCountRunResponse)
def count_item_from_image(
    item_id: str,
    file: UploadFile = File(...),
    provider: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    service = AiCountService(db)
    run = service.count_from_image(file, actor_user=user, item_id=item_id, provider_override=provider)
    return AiCountRunResponse(**service.serialize_run(run))


@router.post("/{item_id}/ai-count-runs/{run_id}/apply", response_model=ItemAiCountApplyResponse)
def apply_item_ai_count(
    item_id: str,
    run_id: str,
    confirmation: AiCountConfirmation,
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    payload = AiCountService(db).apply_item_count_run(item_id, run_id, user, confirmation.checked_count)
    return ItemAiCountApplyResponse(**payload)


@router.get("/{item_id}/reservations", response_model=list[ReservationResponse])
def list_item_reservations(item_id: str, db: Session = Depends(get_db), _=Depends(require_role("VIEWER"))):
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
    user=Depends(require_role("EDITOR")),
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
