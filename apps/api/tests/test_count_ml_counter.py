from pathlib import Path
import pickle

import numpy as np
import pytest

from app.integrations.count_ml_counter import CountMLImageCounter


def _build_model(path: Path, count: int = 22) -> None:
    image_size = 4
    feature_len = image_size * image_size + 7
    artifact = {
        "image_size": image_size,
        "k": 1,
        "x_train": np.zeros((1, feature_len), dtype=np.float32),
        "y_train": np.array([count], dtype=np.int32),
        "model_version": "unit-v1",
        "trained_at": "2026-04-10T12:00:00Z",
    }
    with path.open("wb") as file:
        pickle.dump(artifact, file)


def test_count_ml_counter_loads_model_and_predicts(tmp_path):
    model_path = tmp_path / "count-model.pkl"
    _build_model(model_path, count=22)
    fixture_path = Path(__file__).parent / "fixtures" / "ai" / "objekt-22.png"
    image_bytes = fixture_path.read_bytes()

    result = CountMLImageCounter(model_path=str(model_path)).count_image(image_bytes=image_bytes, mime_type="image/png")

    assert result["result_count"] == 22
    assert result["grouped_result_json"]["provider"] == "count_ml"
    assert result["grouped_result_json"]["model_version"] == "unit-v1"
    assert result["grouped_result_json"]["trained_at"] == "2026-04-10T12:00:00Z"


def test_count_ml_counter_raises_for_missing_model(tmp_path):
    missing_path = tmp_path / "missing.pkl"
    with pytest.raises(RuntimeError, match="COUNT_ML_MODEL_NOT_FOUND"):
        CountMLImageCounter(model_path=str(missing_path))
