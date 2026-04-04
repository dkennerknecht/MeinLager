from openai import OpenAI

from app.core.config import settings


class OpenAIImageCounter:
    def __init__(self) -> None:
        self.client = OpenAI(api_key=settings.openai_api_key) if settings.openai_api_key else None

    def count_image(self, image_bytes: bytes, mime_type: str) -> dict:
        if not self.client:
            raise RuntimeError("OPENAI_API_KEY missing")
        return {
            "result_count": None,
            "confidence": None,
            "grouped_result_json": {"provider": "configured", "mime_type": mime_type, "bytes": len(image_bytes)},
            "notes": "Provider integration is configured. Concrete prompt tuning can be refined later.",
            "raw_provider_response_json": {"configured": True},
        }
