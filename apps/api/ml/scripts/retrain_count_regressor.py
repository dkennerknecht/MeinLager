from __future__ import annotations

import argparse
import hashlib
import json
import os
import pickle
import shutil
import sys
from datetime import UTC, datetime
from pathlib import Path

import numpy as np

from count_regression_common import extract_features, load_count_dataset, round_prediction


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Retrain count regressor, benchmark, and promote with quality gate.")
    parser.add_argument("--dataset-csv", required=True, help="Path to CSV with columns image_path,count[,split].")
    parser.add_argument(
        "--model-out",
        default="",
        help="Candidate model output path. Defaults to <active-model>.candidate.pkl",
    )
    parser.add_argument(
        "--active-model",
        default="apps/api/ml/models/count-regressor.user22.pkl",
        help="Active model path to replace when gate passes.",
    )
    parser.add_argument("--report-dir", default="apps/api/ml/reports", help="Directory for JSON reports.")
    parser.add_argument("--image-size", type=int, default=96, help="Feature extraction resize.")
    parser.add_argument("--seed", type=int, default=42, help="Random seed for fallback split.")
    parser.add_argument("--test-size", type=float, default=0.2, help="Fallback test split ratio when split column missing.")
    parser.add_argument("--k", type=int, default=3, help="k for kNN regressor.")
    parser.add_argument(
        "--gate-exact-min",
        type=float,
        default=0.95,
        help="Required exact-match rate on test set for promotion.",
    )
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


def model_version_for(training_descriptor: str) -> str:
    digest = hashlib.sha256(training_descriptor.encode("utf-8")).hexdigest()[:12]
    return f"count-ml-{digest}"


def ensure_api_imports() -> None:
    repo_root = Path(__file__).resolve().parents[4]
    api_root = repo_root / "apps" / "api"
    sys.path.insert(0, str(api_root))


def main() -> None:
    args = parse_args()
    dataset_csv = Path(args.dataset_csv).resolve()
    active_model_path = Path(args.active_model).resolve()
    candidate_model_path = Path(args.model_out).resolve() if args.model_out else active_model_path.with_suffix(".candidate.pkl")
    report_dir = Path(args.report_dir).resolve()

    entries = load_count_dataset(dataset_csv)
    features = np.stack([extract_features(entry.image_path, image_size=args.image_size) for entry in entries], axis=0)
    targets = np.array([entry.count for entry in entries], dtype=np.int32)
    paths = [str(entry.image_path) for entry in entries]
    has_split = any(entry.split for entry in entries)

    if has_split:
        train_indices = np.array([index for index, entry in enumerate(entries) if entry.split == "train"], dtype=np.int32)
        test_indices = np.array([index for index, entry in enumerate(entries) if entry.split == "test"], dtype=np.int32)
        if len(train_indices) == 0:
            raise ValueError("Dataset split mode requires at least one row with split=train.")
        if len(test_indices) == 0:
            raise ValueError("Dataset split mode requires at least one row with split=test.")
        split_strategy = "csv_split"
    else:
        train_indices, test_indices = split_indices(total=len(entries), test_size=args.test_size, seed=args.seed)
        split_strategy = "generated_split"

    x_train = features[train_indices]
    y_train = targets[train_indices]
    x_test = features[test_indices]
    y_test = targets[test_indices]

    train_pred = knn_predict(x_train, y_train, x_train, k=args.k)
    test_pred = knn_predict(x_train, y_train, x_test, k=args.k)
    train_metrics = summarize(y_train, train_pred)
    test_metrics = summarize(y_test, test_pred)

    trained_at = datetime.now(UTC).isoformat()
    model_version = model_version_for(
        "|".join(
            [
                str(dataset_csv),
                trained_at,
                str(len(entries)),
                str(args.image_size),
                str(args.k),
                str(sorted({int(value) for value in targets})),
            ]
        )
    )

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

    candidate_model_path.parent.mkdir(parents=True, exist_ok=True)
    with candidate_model_path.open("wb") as file:
        pickle.dump(artifact, file)

    ensure_api_imports()
    from app.integrations.opencv_counter import OpenCVImageCounter

    counter = OpenCVImageCounter()
    test_rows = []
    opencv_predictions = []
    for offset, index in enumerate(test_indices):
        entry = entries[int(index)]
        image_bytes = entry.image_path.read_bytes()
        opencv_result = counter.count_image(image_bytes=image_bytes, mime_type="image/jpeg")
        predicted = int(opencv_result["result_count"])
        opencv_predictions.append(predicted)
        test_rows.append(
            {
                "image": str(entry.image_path),
                "expected_count": int(entry.count),
                "opencv_count": predicted,
                "count_ml_count": int(round_prediction(test_pred[offset])),
            }
        )

    opencv_test_metrics = summarize(y_test, np.array(opencv_predictions, dtype=np.float32))
    exact_match_rate_test = float(test_metrics["exact_match_rate"])
    gate_passed = exact_match_rate_test >= float(args.gate_exact_min)

    promoted = False
    if gate_passed:
        active_model_path.parent.mkdir(parents=True, exist_ok=True)
        tmp_path = active_model_path.with_suffix(f".tmp.{os.getpid()}")
        shutil.copy2(candidate_model_path, tmp_path)
        os.replace(tmp_path, active_model_path)
        promoted = True

    report_dir.mkdir(parents=True, exist_ok=True)
    report_timestamp = datetime.now(UTC).strftime("%Y%m%dT%H%M%SZ")
    report_path = report_dir / f"count-retrain-{report_timestamp}.json"
    report_payload = {
        "dataset_csv": str(dataset_csv),
        "candidate_model_path": str(candidate_model_path),
        "active_model_path": str(active_model_path),
        "trained_at": trained_at,
        "model_version": model_version,
        "split_strategy": split_strategy,
        "gate": {
            "metric": "exact_match_rate_test",
            "threshold": float(args.gate_exact_min),
            "actual": round(exact_match_rate_test, 4),
            "passed": gate_passed,
        },
        "metrics": {
            "count_ml": {
                "train": train_metrics,
                "test": test_metrics,
            },
            "opencv": {
                "test": opencv_test_metrics,
            },
        },
        "rows_test": test_rows,
        "promoted": promoted,
    }
    report_path.write_text(json.dumps(report_payload, indent=2), encoding="utf-8")

    print(f"Candidate model: {candidate_model_path}")
    print(f"Report written: {report_path}")
    print(f"Gate exact_match_rate_test={exact_match_rate_test:.4f} threshold={args.gate_exact_min:.4f} passed={gate_passed}")
    print(f"Promoted: {promoted}")

    if not gate_passed:
        raise SystemExit(2)


if __name__ == "__main__":
    main()
