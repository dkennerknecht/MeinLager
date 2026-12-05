from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, StringConstraints


CaptureTargetKind = Literal["drawer", "shelf"]
CaptureSuggestionStatus = Literal["disabled", "queued", "processing", "suggested", "unknown", "failed"]
CaptureTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]


class CaptureTargetResponse(BaseModel):
    kind: CaptureTargetKind
    id: str
    label: str


class CaptureDraftResponse(BaseModel):
    id: str
    target: CaptureTargetResponse
    photo_url: str | None
    suggestion_status: CaptureSuggestionStatus
    suggested_title: str | None
    created_at: datetime
    published_at: datetime | None
    published_item_id: str | None


class CaptureDraftPage(BaseModel):
    drafts: list[CaptureDraftResponse]
    has_more: bool
    ai_available: bool


class CapturePublishRequest(BaseModel):
    title: CaptureTitle


class CapturePublishedResponse(BaseModel):
    item_id: str


class CaptureDiscardedResponse(BaseModel):
    deleted: bool
