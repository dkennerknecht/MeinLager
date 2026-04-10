from datetime import datetime

from pydantic import BaseModel


class AiTrainingSampleResponse(BaseModel):
    id: str
    count: int
    image_path: str
    original_name: str | None = None
    mime_type: str | None = None
    file_size_bytes: int | None = None
    created_by_user_id: str | None = None
    created_at: datetime


class UploadAiTrainingSamplesResponse(BaseModel):
    samples: list[AiTrainingSampleResponse]


class StartAiTrainingRequest(BaseModel):
    gate_exact_min: float = 0.95
    image_sizes: list[int] | None = None
    k_values: list[int] | None = None


class AiTrainingRunResponse(BaseModel):
    id: str
    status: str
    started_at: datetime | None = None
    completed_at: datetime | None = None
    gate_exact_min: float
    gate_passed: bool | None = None
    promoted: bool
    active_model_path: str | None = None
    candidate_model_path: str | None = None
    report_path: str | None = None
    summary_json: dict | None = None
    error_message: str | None = None
    created_by_user_id: str | None = None
    created_at: datetime


class StartAiTrainingResponse(BaseModel):
    run: AiTrainingRunResponse
