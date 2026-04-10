from __future__ import annotations

import hashlib
import pickle
from pathlib import Path

import cv2
import numpy as np

from app.core.config import settings


class CountMLImageCounter:
    def __init__(self, model_path: str | None = None) -> None:
        configured_path = model_path or settings.count_ml_model_path
        path = Path(configured_path).expanduser()
        if not path.is_absolute():
            path = Path.cwd() / path
        self.model_path = path.resolve()
        self.artifact = self._load_artifact(self.model_path)

    def count_image(self, image_bytes: bytes, mime_type: str) -> dict:
        image_size = int(self.artifact["image_size"])
        x_train = np.array(self.artifact["x_train"], dtype=np.float32)
        y_train = np.array(self.artifact["y_train"], dtype=np.int32)
        k = max(1, min(int(self.artifact.get("k", 3)), len(x_train)))

        image = self._decode_image(image_bytes)
        feature = self._extract_features_from_array(image, image_size=image_size)
        distances = np.sum((x_train - feature) ** 2, axis=1)
        nearest = np.argpartition(distances, k - 1)[:k]
        nearest_labels = y_train[nearest]
        raw_prediction = float(np.mean(nearest_labels))
        result_count = max(0, int(round(raw_prediction)))

        nearest_distances = distances[nearest]
        similarity = float(1.0 / (1.0 + float(np.mean(nearest_distances))))
        consensus = float(np.mean(nearest_labels == result_count))
        confidence = round(max(0.2, min(0.99, 0.35 + (0.4 * consensus) + (0.25 * similarity))), 4)

        model_version = str(self.artifact.get("model_version") or self._fallback_model_version())
        trained_at = self.artifact.get("trained_at")
        trained_at_str = str(trained_at) if trained_at else None

        meta = {
            "nearest_neighbor_labels": [int(value) for value in nearest_labels.tolist()],
            "nearest_neighbor_distances": [round(float(value), 6) for value in nearest_distances.tolist()],
            "k": int(k),
            "image_size": int(image_size),
            "sample_count": int(self.artifact.get("sample_count", len(y_train))),
            "model_path": str(self.model_path),
        }

        return {
            "result_count": result_count,
            "confidence": confidence,
            "grouped_result_json": {
                "provider": "count_ml",
                "model_version": model_version,
                "trained_at": trained_at_str,
                "meta": meta,
                "mime_type": mime_type,
                "bytes": len(image_bytes),
            },
            "notes": "Local Count-ML kNN regression estimate.",
            "raw_provider_response_json": {
                "provider": "count_ml",
                "raw_prediction": round(raw_prediction, 6),
                "consensus": round(consensus, 6),
                "similarity": round(similarity, 6),
                "model_version": model_version,
                "trained_at": trained_at_str,
                "meta": meta,
            },
        }

    def _fallback_model_version(self) -> str:
        digest = hashlib.sha256(self.model_path.read_bytes()).hexdigest()[:12]
        return f"count-ml-{digest}"

    def _load_artifact(self, model_path: Path) -> dict:
        if not model_path.exists():
            raise RuntimeError(f"COUNT_ML_MODEL_NOT_FOUND: {model_path}")
        try:
            with model_path.open("rb") as file:
                artifact = pickle.load(file)
        except Exception as exc:  # pragma: no cover
            raise RuntimeError(f"COUNT_ML_MODEL_INVALID: {model_path}") from exc
        if not isinstance(artifact, dict):
            raise RuntimeError("COUNT_ML_MODEL_INVALID: artifact must be a dict.")
        required = ("x_train", "y_train", "image_size")
        missing = [key for key in required if key not in artifact]
        if missing:
            raise RuntimeError(f"COUNT_ML_MODEL_INVALID: missing keys {missing}.")
        x_train = np.array(artifact["x_train"], dtype=np.float32)
        y_train = np.array(artifact["y_train"], dtype=np.int32)
        if x_train.ndim != 2 or y_train.ndim != 1:
            raise RuntimeError("COUNT_ML_MODEL_INVALID: invalid x_train/y_train shape.")
        if len(x_train) == 0 or len(y_train) == 0:
            raise RuntimeError("COUNT_ML_MODEL_INVALID: empty training data.")
        if len(x_train) != len(y_train):
            raise RuntimeError("COUNT_ML_MODEL_INVALID: x_train and y_train length mismatch.")
        artifact["x_train"] = x_train
        artifact["y_train"] = y_train
        artifact["image_size"] = int(artifact["image_size"])
        return artifact

    def _decode_image(self, image_bytes: bytes) -> np.ndarray:
        buffer = np.frombuffer(image_bytes, dtype=np.uint8)
        image = cv2.imdecode(buffer, cv2.IMREAD_GRAYSCALE)
        if image is None:
            raise ValueError("Unable to decode image.")
        return image

    def _extract_features_from_array(self, image: np.ndarray, image_size: int) -> np.ndarray:
        resized = cv2.resize(image, (image_size, image_size), interpolation=cv2.INTER_AREA)
        resized_float = resized.astype(np.float32) / 255.0
        flat = resized_float.flatten()

        edges = cv2.Canny(resized, threshold1=60, threshold2=160)
        lap_var = float(cv2.Laplacian(resized, cv2.CV_64F).var())
        extras = np.array(
            [
                float(resized_float.mean()),
                float(resized_float.std()),
                float(np.percentile(resized_float, 10)),
                float(np.percentile(resized_float, 50)),
                float(np.percentile(resized_float, 90)),
                float(np.count_nonzero(edges) / edges.size),
                lap_var,
            ],
            dtype=np.float32,
        )
        return np.concatenate([flat, extras], dtype=np.float32)
