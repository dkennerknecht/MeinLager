from pydantic import BaseModel, Field


class AiCountConfirmation(BaseModel):
    checked_count: int = Field(strict=True, ge=0)


class AiCountResponse(BaseModel):
    result_count: int | None = None
    confidence: float | None = None
    grouped_result_json: dict | None = None
    notes: str | None = None


class AiCountRunResponse(BaseModel):
    id: str
    status: str
    result_count: int | None = None
    confidence: float | None = None
    provider: str | None = None
    model_version: str | None = None
    trained_at: str | None = None
    meta: dict | None = None
    can_apply: bool = False
