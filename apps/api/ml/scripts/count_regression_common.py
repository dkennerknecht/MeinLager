from __future__ import annotations

import csv
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np


SUPPORTED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
VALID_SPLITS = {"train", "val", "test"}


@dataclass
class CountDatasetEntry:
    image_path: Path
    count: int
    split: str | None = None


def _resolve_image_path(csv_path: Path, raw_path: str) -> Path:
    candidate = Path(raw_path.strip())
    if not candidate.is_absolute():
        candidate = (csv_path.parent / candidate).resolve()
    return candidate


def load_count_dataset(csv_path: Path) -> list[CountDatasetEntry]:
    if not csv_path.exists():
        raise FileNotFoundError(f"Dataset CSV not found: {csv_path}")

    entries: list[CountDatasetEntry] = []
    with csv_path.open("r", encoding="utf-8", newline="") as file:
        reader = csv.DictReader(file)
        if not reader.fieldnames:
            raise ValueError("Dataset CSV is empty.")

        normalized = {name.strip().lower(): name for name in reader.fieldnames}
        image_column = normalized.get("image_path") or normalized.get("image")
        count_column = normalized.get("count")
        split_column = normalized.get("split")
        if not image_column or not count_column:
            raise ValueError("Dataset CSV requires columns: image_path,count (optional: split).")

        for index, row in enumerate(reader, start=2):
            raw_image_path = (row.get(image_column) or "").strip()
            raw_count = (row.get(count_column) or "").strip()
            raw_split = (row.get(split_column) or "").strip().lower() if split_column else ""
            if not raw_image_path:
                raise ValueError(f"Row {index}: image_path is required.")
            if not raw_count:
                raise ValueError(f"Row {index}: count is required.")

            try:
                count = int(raw_count)
            except ValueError as exc:
                raise ValueError(f"Row {index}: count must be an integer.") from exc
            if count < 0:
                raise ValueError(f"Row {index}: count must be >= 0.")

            split = raw_split or None
            if split is not None and split not in VALID_SPLITS:
                raise ValueError(f"Row {index}: split must be one of train|val|test.")

            image_path = _resolve_image_path(csv_path, raw_image_path)
            if not image_path.exists():
                raise FileNotFoundError(f"Row {index}: image not found: {image_path}")
            if image_path.suffix.lower() not in SUPPORTED_IMAGE_EXTENSIONS:
                raise ValueError(f"Row {index}: unsupported image extension: {image_path.suffix}")

            entries.append(CountDatasetEntry(image_path=image_path, count=count, split=split))

    if not entries:
        raise ValueError("Dataset CSV has no rows.")
    return entries


def extract_features(image_path: Path, image_size: int = 96) -> np.ndarray:
    image = cv2.imread(str(image_path), cv2.IMREAD_GRAYSCALE)
    if image is None:
        raise ValueError(f"Unable to decode image: {image_path}")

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


def round_prediction(value: float) -> int:
    return max(0, int(round(float(value))))
