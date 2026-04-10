from pathlib import Path

import pytest

from app.integrations.opencv_counter import OpenCVImageCounter


def test_opencv_counter_counts_22_objects_for_regression_fixture():
    fixture_path = Path(__file__).parent / "fixtures" / "ai" / "objekt-22.png"
    image_bytes = fixture_path.read_bytes()

    result = OpenCVImageCounter().count_image(image_bytes=image_bytes, mime_type="image/png")

    assert result["result_count"] == 22
    assert result["confidence"] is not None
    assert result["confidence"] >= 0.5
    assert result["grouped_result_json"]["provider"] == "opencv"


def test_opencv_counter_rejects_invalid_image_payload():
    with pytest.raises(ValueError, match="Unable to decode image"):
        OpenCVImageCounter().count_image(image_bytes=b"not-an-image", mime_type="image/png")
