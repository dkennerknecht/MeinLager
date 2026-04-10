import os
from pathlib import Path

import pytest
from openai import APIConnectionError, APITimeoutError, RateLimitError

from app.core.config import settings
from app.integrations.openai import OpenAIImageCounter


FIXTURE_PATH = Path(__file__).parent / "fixtures" / "ai" / "objekt-22.png"


def test_openai_counts_22_objects_in_objekt_fixture():
    if os.getenv("RUN_OPENAI_LIVE_TESTS") != "1":
        pytest.skip("Set RUN_OPENAI_LIVE_TESTS=1 to run live OpenAI regression tests.")
    if not settings.openai_api_key:
        pytest.skip("OPENAI_API_KEY is missing.")
    if not FIXTURE_PATH.exists():
        pytest.skip(f"Fixture not found: {FIXTURE_PATH}")

    image_bytes = FIXTURE_PATH.read_bytes()
    try:
        result = OpenAIImageCounter().count_image(image_bytes=image_bytes, mime_type="image/png")
    except (RateLimitError, APITimeoutError, APIConnectionError) as exc:
        pytest.skip(f"Live OpenAI test skipped due to provider/quota issue: {exc}")

    assert result["result_count"] == 22
