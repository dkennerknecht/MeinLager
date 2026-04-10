from __future__ import annotations

import argparse
import json
from datetime import UTC, datetime
from pathlib import Path

import numpy as np

from count_regression_common import extract_features, load_count_dataset, round_prediction


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Grid-search best image_size and k for count-regressor on current dataset split.")
    parser.add_argument("--dataset-csv", required=True, help="Path to CSV with columns image_path,count[,split].")
    parser.add_argument("--image-sizes", default="64,96,128,160,192", help="Comma-separated image sizes.")
    parser.add_argument("--k-values", default="1,2,3,4,5,7,9", help="Comma-separated k values.")
    parser.add_argument("--top-k", type=int, default=5, help="How many top configs to print.")
    parser.add_argument("--seed", type=int, default=42, help="Random seed for fallback split.")
    parser.add_argument("--test-size", type=float, default=0.2, help="Fallback test ratio when split column missing.")
    parser.add_argument("--report-json", default="", help="Optional JSON report path.")
    return parser.parse_args()


def parse_int_list(raw: str, label: str) -> list[int]:
    values = []
    for entry in raw.split(","):
        value = entry.strip()
        if not value:
            continue
        values.append(int(value))
    if not values:
        raise ValueError(f"{label} must contain at least one integer.")
    return sorted(set(values))


def split_indices(total: int, test_size: float, seed: int) -> tuple[np.ndarray, np.ndarray]:
    if total < 2:
        raise ValueError("Need at least 2 samples for train/test split.")
    rng = np.random.default_rng(seed)
    indices = np.arange(total, dtype=np.int32)
    rng.shuffle(indices)
    test_count = int(round(total * test_size))
    test_count = max(1, min(total - 1, test_count))
    return indices[test_count:], indices[:test_count]


def knn_predict(x_train: np.ndarray, y_train: np.ndarray, x_eval: np.ndarray, k: int) -> np.ndarray:
    k = max(1, min(k, len(x_train)))
    predictions: list[float] = []
    for vector in x_eval:
        distances = np.sum((x_train - vector) ** 2, axis=1)
        nearest = np.argpartition(distances, k - 1)[:k]
        predictions.append(float(np.mean(y_train[nearest])))
    return np.array(predictions, dtype=np.float32)


def summarize(expected: np.ndarray, predicted_raw: np.ndarray) -> dict:
    rounded = np.array([round_prediction(value) for value in predicted_raw], dtype=np.int32)
    mae = float(np.mean(np.abs(rounded - expected)))
    exact = float(np.mean(rounded == expected))
    return {
        "samples": int(len(expected)),
        "mae": round(mae, 4),
        "exact_match_rate": round(exact, 4),
        "min": int(rounded.min()) if len(rounded) else None,
        "max": int(rounded.max()) if len(rounded) else None,
    }


def main() -> None:
    args = parse_args()
    dataset_csv = Path(args.dataset_csv).resolve()
    image_sizes = parse_int_list(args.image_sizes, "image_sizes")
    k_values = parse_int_list(args.k_values, "k_values")
    top_k = max(1, int(args.top_k))

    entries = load_count_dataset(dataset_csv)
    targets = np.array([entry.count for entry in entries], dtype=np.int32)
    has_split = any(entry.split for entry in entries)

    if has_split:
        train_indices = np.array([idx for idx, entry in enumerate(entries) if entry.split == "train"], dtype=np.int32)
        test_indices = np.array([idx for idx, entry in enumerate(entries) if entry.split == "test"], dtype=np.int32)
        if len(train_indices) == 0:
            raise ValueError("Dataset split mode requires at least one row with split=train.")
        if len(test_indices) == 0:
            raise ValueError("Dataset split mode requires at least one row with split=test.")
        split_strategy = "csv_split"
    else:
        train_indices, test_indices = split_indices(total=len(entries), test_size=args.test_size, seed=args.seed)
        split_strategy = "generated_split"

    feature_cache: dict[int, np.ndarray] = {}
    rows = []
    for image_size in image_sizes:
        features = np.stack([extract_features(entry.image_path, image_size=image_size) for entry in entries], axis=0)
        feature_cache[image_size] = features
        x_train = features[train_indices]
        y_train = targets[train_indices]
        x_test = features[test_indices]
        y_test = targets[test_indices]

        for k in k_values:
            test_pred = knn_predict(x_train, y_train, x_test, k=k)
            metrics = summarize(y_test, test_pred)
            rows.append(
                {
                    "image_size": int(image_size),
                    "k": int(k),
                    "metrics_test": metrics,
                }
            )

    rows.sort(key=lambda entry: (-entry["metrics_test"]["exact_match_rate"], entry["metrics_test"]["mae"]))
    best = rows[0]

    print(f"Dataset: {dataset_csv}")
    print(f"Split strategy: {split_strategy} (train={len(train_indices)}, test={len(test_indices)})")
    print("Top configs (exact desc, mae asc):")
    for entry in rows[:top_k]:
        metrics = entry["metrics_test"]
        print(
            f"  image_size={entry['image_size']} k={entry['k']} "
            f"exact={metrics['exact_match_rate']:.4f} mae={metrics['mae']:.4f}"
        )

    print("\nBest config:")
    print(
        f"image_size={best['image_size']} k={best['k']} "
        f"exact={best['metrics_test']['exact_match_rate']:.4f} mae={best['metrics_test']['mae']:.4f}"
    )
    print("\nRecommended retrain command:")
    print(
        "make ml-count-retrain "
        f"DATASET_CSV={dataset_csv} "
        "ACTIVE_MODEL=apps/api/ml/models/count-regressor.user22.pkl "
        f"IMAGE_SIZE={best['image_size']} K={best['k']} GATE_EXACT_MIN=0.95"
    )

    if args.report_json:
        report_path = Path(args.report_json).resolve()
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report = {
            "dataset_csv": str(dataset_csv),
            "created_at": datetime.now(UTC).isoformat(),
            "split_strategy": split_strategy,
            "train_samples": int(len(train_indices)),
            "test_samples": int(len(test_indices)),
            "image_sizes": image_sizes,
            "k_values": k_values,
            "best": best,
            "results": rows,
        }
        report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"\nReport written to: {report_path}")


if __name__ == "__main__":
    main()
