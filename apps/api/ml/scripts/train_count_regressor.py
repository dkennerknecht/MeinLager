from __future__ import annotations

import argparse
import hashlib
import pickle
from datetime import UTC, datetime
from pathlib import Path

import numpy as np

from count_regression_common import extract_features, load_count_dataset, round_prediction


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train local count regressor from image,count CSV (no boxes).")
    parser.add_argument("--dataset-csv", required=True, help="Path to CSV with columns image_path,count[,split].")
    parser.add_argument("--model-out", default="apps/api/ml/models/count-regressor.pkl", help="Output model path.")
    parser.add_argument("--image-size", type=int, default=96, help="Feature extraction resize.")
    parser.add_argument("--seed", type=int, default=42, help="Random seed.")
    parser.add_argument("--test-size", type=float, default=0.2, help="Test split when split column is not provided.")
    parser.add_argument("--k", type=int, default=3, help="k for kNN regressor.")
    return parser.parse_args()


def split_indices(total: int, test_size: float, seed: int) -> tuple[np.ndarray, np.ndarray]:
    if total < 2:
        raise ValueError("Need at least 2 samples for train/test split.")
    rng = np.random.default_rng(seed)
    indices = np.arange(total, dtype=np.int32)
    rng.shuffle(indices)
    test_count = int(round(total * test_size))
    test_count = max(1, min(total - 1, test_count))
    test_idx = indices[:test_count]
    train_idx = indices[test_count:]
    return train_idx, test_idx


def knn_predict(x_train: np.ndarray, y_train: np.ndarray, x_eval: np.ndarray, k: int) -> np.ndarray:
    k = max(1, min(k, len(x_train)))
    predictions: list[float] = []
    for vector in x_eval:
        distances = np.sum((x_train - vector) ** 2, axis=1)
        nearest = np.argpartition(distances, k - 1)[:k]
        predictions.append(float(np.mean(y_train[nearest])))
    return np.array(predictions, dtype=np.float32)


def evaluate_split(name: str, expected: np.ndarray, predicted: np.ndarray) -> dict:
    rounded = np.array([round_prediction(value) for value in predicted], dtype=np.int32)
    mae = float(np.mean(np.abs(rounded - expected)))
    exact = float(np.mean(rounded == expected))
    print(f"{name}: samples={len(expected)} mae={mae:.4f} exact_match={exact:.4f}")
    return {
        "samples": int(len(expected)),
        "mae": round(mae, 4),
        "exact_match_rate": round(exact, 4),
    }


def main() -> None:
    args = parse_args()
    dataset_csv = Path(args.dataset_csv).resolve()
    model_out = Path(args.model_out).resolve()

    entries = load_count_dataset(dataset_csv)
    has_split = any(entry.split for entry in entries)

    features = np.stack([extract_features(entry.image_path, image_size=args.image_size) for entry in entries], axis=0)
    targets = np.array([entry.count for entry in entries], dtype=np.int32)
    paths = [str(entry.image_path) for entry in entries]

    if has_split:
        train_indices = np.array([index for index, entry in enumerate(entries) if entry.split == "train"], dtype=np.int32)
        test_indices = np.array(
            [index for index, entry in enumerate(entries) if entry.split in {"val", "test"}],
            dtype=np.int32,
        )
        if len(train_indices) == 0:
            raise ValueError("Dataset split mode requires at least one row with split=train.")
        if len(test_indices) == 0:
            raise ValueError("Dataset split mode requires at least one row with split=val or split=test.")
    else:
        train_indices, test_indices = split_indices(total=len(entries), test_size=args.test_size, seed=args.seed)

    x_train = features[train_indices]
    y_train = targets[train_indices]
    x_test = features[test_indices]
    y_test = targets[test_indices]

    train_pred = knn_predict(x_train, y_train, x_train, k=args.k)
    test_pred = knn_predict(x_train, y_train, x_test, k=args.k)
    train_metrics = evaluate_split("train", y_train, train_pred)
    test_metrics = evaluate_split("test", y_test, test_pred)

    trained_at = datetime.now(UTC).isoformat()
    hash_input = "|".join(
        [
            str(dataset_csv),
            trained_at,
            str(len(entries)),
            str(args.image_size),
            str(args.k),
            str(sorted({int(value) for value in targets})),
        ]
    ).encode("utf-8")
    model_version = f"count-ml-{hashlib.sha256(hash_input).hexdigest()[:12]}"

    model_out.parent.mkdir(parents=True, exist_ok=True)
    artifact = {
        "model_type": "count_regressor_knn",
        "image_size": int(args.image_size),
        "k": int(args.k),
        "x_train": x_train.astype(np.float32),
        "y_train": y_train.astype(np.int32),
        "dataset_csv": str(dataset_csv),
        "sample_count": len(entries),
        "unique_counts": sorted({int(value) for value in targets}),
        "paths": paths,
        "trained_at": trained_at,
        "model_version": model_version,
        "metrics": {
            "train": train_metrics,
            "test": test_metrics,
        },
    }
    with model_out.open("wb") as file:
        pickle.dump(artifact, file)
    print(f"Saved model to {model_out} ({model_version})")


if __name__ == "__main__":
    main()
