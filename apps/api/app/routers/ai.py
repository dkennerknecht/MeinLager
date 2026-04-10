from fastapi import APIRouter, Depends, File, Query, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.ai import AiCountRunResponse
from app.services.ai_count_service import AiCountService

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])


@router.post("/count-from-image", response_model=AiCountRunResponse)
async def count_from_image(
    file: UploadFile = File(...),
    provider: str | None = Query(default=None),
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    service = AiCountService(db)
    run = await service.count_from_image(file, actor_user=user, provider_override=provider)
    return AiCountRunResponse(**service.serialize_run(run))
