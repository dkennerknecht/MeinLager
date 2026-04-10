from fastapi import APIRouter, Depends, File, Form, UploadFile
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.ai_training import (
    AiTrainingRunResponse,
    AiTrainingSampleResponse,
    StartAiTrainingRequest,
    StartAiTrainingResponse,
    UploadAiTrainingSamplesResponse,
)
from app.services.ai_training_service import AiTrainingService

router = APIRouter(prefix="/api/v1/admin/ai-training", tags=["admin-ai-training"])


@router.get("/samples", response_model=list[AiTrainingSampleResponse])
def list_training_samples(db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    service = AiTrainingService(db)
    return [AiTrainingSampleResponse(**service.serialize_sample(sample)) for sample in service.list_samples()]


@router.post("/samples", response_model=UploadAiTrainingSamplesResponse)
async def upload_training_samples(
    count: int = Form(...),
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    actor_user=Depends(require_role("ADMINISTRATOR")),
):
    service = AiTrainingService(db)
    created = service.upload_samples(count=count, files=files, actor_user=actor_user)
    return UploadAiTrainingSamplesResponse(samples=[AiTrainingSampleResponse(**service.serialize_sample(sample)) for sample in created])


@router.get("/runs", response_model=list[AiTrainingRunResponse])
def list_training_runs(db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    service = AiTrainingService(db)
    return [AiTrainingRunResponse(**service.serialize_run(run)) for run in service.list_runs()]


@router.get("/runs/{run_id}", response_model=AiTrainingRunResponse)
def get_training_run(run_id: str, db: Session = Depends(get_db), _=Depends(require_role("ADMINISTRATOR"))):
    service = AiTrainingService(db)
    run = service.get_run(run_id)
    return AiTrainingRunResponse(**service.serialize_run(run))


@router.post("/runs", response_model=StartAiTrainingResponse)
def start_training_run(
    payload: StartAiTrainingRequest,
    db: Session = Depends(get_db),
    actor_user=Depends(require_role("ADMINISTRATOR")),
):
    service = AiTrainingService(db)
    run = service.start_run(
        actor_user=actor_user,
        gate_exact_min=payload.gate_exact_min,
        image_sizes=payload.image_sizes,
        k_values=payload.k_values,
    )
    return StartAiTrainingResponse(run=AiTrainingRunResponse(**service.serialize_run(run)))
