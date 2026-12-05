from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.models.media import ItemImageEdit
from app.schemas.item_image_edits import ItemImageEditResponse
from app.services.item_photo_edits import get_item_photo, photo_edit_response, request_photo_edit


router = APIRouter(prefix="/api/v1/items", tags=["item photos"])


@router.get("/{item_id}/images/{image_id}/ai-edit", response_model=ItemImageEditResponse)
def get_image_edit(
    item_id: UUID, image_id: UUID, db: Session = Depends(get_db), _=Depends(require_role("VIEWER")),
):
    get_item_photo(db, str(item_id), str(image_id))
    return photo_edit_response(db.get(ItemImageEdit, str(image_id)))


@router.post("/{item_id}/images/{image_id}/ai-edit", response_model=ItemImageEditResponse, status_code=202)
def start_image_edit(
    item_id: UUID, image_id: UUID, db: Session = Depends(get_db), _=Depends(require_role("EDITOR")),
):
    return request_photo_edit(db, str(item_id), str(image_id))
