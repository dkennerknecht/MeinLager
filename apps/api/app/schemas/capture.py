from datetime import datetime
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints


CaptureTargetKind = Literal["drawer", "shelf"]
CaptureSuggestionStatus = Literal["disabled", "queued", "processing", "suggested", "unknown", "failed"]
CaptureTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
CaptureDescription = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]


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
    suggested_description: str | None = None
    detail_photo_urls: list[str] = Field(default_factory=list)
    detail_photo_limit: int = 0
    created_at: datetime
    published_at: datetime | None
    published_item_id: str | None


class CaptureDraftPage(BaseModel):
    drafts: list[CaptureDraftResponse]
    has_more: bool
    ai_available: bool


class CapturePublishRequest(BaseModel):
    title: CaptureTitle
    description: CaptureDescription | None = None


class CapturePublishedResponse(BaseModel):
    item_id: str


class CaptureDiscardedResponse(BaseModel):
    deleted: bool
