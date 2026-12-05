from typing import Literal

from pydantic import BaseModel


class ItemImageEditResponse(BaseModel):
    available: bool
    status: Literal["not_started", "queued", "processing", "ready", "failed"]
    edited_url: str | None = None
    error: str | None = None
