from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.ai import AiCountRunResponse
from app.services.ai_count_service import AiCountService

router = APIRouter(prefix="/api/v1/ai", tags=["ai"])


@router.post("/count-from-image", response_model=AiCountRunResponse)
async def count_from_image(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user=Depends(require_role("EDITOR")),
):
    run = await AiCountService(db).count_from_image(file, actor_user=user)
    return AiCountRunResponse(id=str(run.id), status=run.status, result_count=run.result_count, confidence=run.confidence)
