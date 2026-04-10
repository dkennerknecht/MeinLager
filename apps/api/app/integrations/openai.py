import base64
import json

from openai import OpenAI

from app.core.config import settings


class OpenAIImageCounter:
    def __init__(self) -> None:
        self.client = OpenAI(api_key=settings.openai_api_key) if settings.openai_api_key else None

    def count_image(self, image_bytes: bytes, mime_type: str) -> dict:
        if not self.client:
            raise RuntimeError("OPENAI_API_KEY missing")

        base64_image = base64.b64encode(image_bytes).decode("ascii")
        response = self.client.chat.completions.create(
            model=settings.openai_image_count_model,
            temperature=0,
            response_format={"type": "json_object"},
            messages=[
                {
                    "role": "system",
                    "content": (
                        "You count visible physical inventory items in one image. "
                        "Work carefully and return strict JSON only."
                    ),
                },
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "text",
                            "text": (
                                "Count all visible units of the same article in this photo. "
                                "Count touching or overlapping parts as separate units if they are separate objects. "
                                "Count partially visible objects once. "
                                "Do a two-pass check before finalizing the number. "
                                "Return JSON with keys: result_count (integer >= 0), "
                                "confidence (number 0..1 or null), notes (string or null), "
                                "hints (array of short strings)."
                            ),
                        },
                        {
                            "type": "image_url",
                            "image_url": {"url": f"data:{mime_type};base64,{base64_image}"},
                        },
                    ],
                },
            ],
        )

        provider_message = ""
        if response.choices and response.choices[0].message and response.choices[0].message.content:
            provider_message = response.choices[0].message.content

        try:
            payload = json.loads(provider_message)
        except json.JSONDecodeError as exc:
            raise ValueError("Provider did not return valid JSON.") from exc

        result_count = _coerce_result_count(payload.get("result_count"))
        confidence = _coerce_confidence(payload.get("confidence"))
        notes = payload.get("notes")
        hints_raw = payload.get("hints")
        hints = [str(entry).strip() for entry in hints_raw if str(entry).strip()] if isinstance(hints_raw, list) else []

        return {
            "result_count": result_count,
            "confidence": confidence,
            "grouped_result_json": {
                "provider": "openai",
                "model": settings.openai_image_count_model,
                "mime_type": mime_type,
                "bytes": len(image_bytes),
                "hints": hints,
            },
            "notes": str(notes).strip() if notes is not None else None,
            "raw_provider_response_json": response.model_dump(),
        }


def _coerce_result_count(value: object) -> int:
    if isinstance(value, bool):
        raise ValueError("result_count must be an integer >= 0.")
    if isinstance(value, int):
        count = value
    elif isinstance(value, float):
        if not value.is_integer():
            raise ValueError("result_count must be a whole number.")
        count = int(value)
    elif isinstance(value, str):
        stripped = value.strip()
        if not stripped.isdigit():
            raise ValueError("result_count must be a numeric string.")
        count = int(stripped)
    else:
        raise ValueError("result_count missing.")

    if count < 0:
        raise ValueError("result_count must not be negative.")
    return count


def _coerce_confidence(value: object) -> float | None:
    if value in (None, ""):
        return None
    if isinstance(value, bool):
        return None
    try:
        confidence = float(value)
    except (TypeError, ValueError):
        return None
    if confidence < 0 or confidence > 1:
        return None
    return round(confidence, 4)
