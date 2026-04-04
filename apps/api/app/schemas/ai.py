from pydantic import BaseModel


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
