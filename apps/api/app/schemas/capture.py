from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, Field, StringConstraints


CaptureTargetKind = Literal["drawer", "shelf"]
CaptureSuggestionStatus = Literal["disabled", "queued", "processing", "suggested", "unknown", "failed"]
CaptureTitle = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
CaptureDescription = Annotated[str, StringConstraints(strip_whitespace=True, max_length=2000)]
CaptureArticleNumber = Annotated[str, StringConstraints(strip_whitespace=True, max_length=120)]
CaptureQuantity = Annotated[int, Field(strict=True, ge=0, le=99999999999)]


class CaptureBinResponse(BaseModel):
    id: str
    label: str


class CaptureTargetResponse(BaseModel):
    kind: CaptureTargetKind
    id: str
    label: str
    bins: list[CaptureBinResponse] = Field(default_factory=list)


class CaptureEntry(BaseModel):
    title: Annotated[str, StringConstraints(strip_whitespace=True, max_length=255)] | None = None
    description: CaptureDescription | None = None
    article_number: CaptureArticleNumber | None = None
    manufacturer: CaptureTitle | None = None
    bin_id: UUID | None = None
    quantity: CaptureQuantity | None = None


class CaptureDraftResponse(BaseModel):
    id: str
    target: CaptureTargetResponse
    photo_url: str | None
    suggestion_status: CaptureSuggestionStatus
    suggested_title: str | None
    suggested_description: str | None = None
    detail_photo_urls: list[str] = Field(default_factory=list)
    detail_photo_limit: int = 0
    entry: CaptureEntry | None = None
    created_at: datetime
    published_at: datetime | None
    published_item_id: str | None


class CaptureDraftPage(BaseModel):
    drafts: list[CaptureDraftResponse]
    has_more: bool
    ai_available: bool


class CapturePublishRequest(CaptureEntry):
    title: CaptureTitle


class CaptureCountResponse(BaseModel):
    quantity: CaptureQuantity | None = None


class CapturePublishedResponse(BaseModel):
    item_id: str


class CaptureDiscardedResponse(BaseModel):
    deleted: bool
