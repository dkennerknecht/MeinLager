from __future__ import annotations

import argparse
import json
import pickle
import sys
from pathlib import Path

import numpy as np

from count_regression_common import extract_features, load_count_dataset, round_prediction


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Benchmark OpenCV count vs trained count-ML model.")
    parser.add_argument("--dataset-csv", required=True, help="CSV with image_path,count[,split].")
    parser.add_argument("--model", default="", help="Optional trained model artifact (.pkl).")
    parser.add_argument("--report-json", default="", help="Optional JSON report output path.")
    parser.add_argument(
        "--require-exact-count",
        type=int,
        default=-1,
        help="Optional strict assertion for all predictions (example: 22).",
    )
    return parser.parse_args()


def summarize(expected: list[int], predicted: list[int]) -> dict:
    if not expected:
        return {"count": 0, "mae": None, "exact_match_rate": None}
    expected_np = np.array(expected, dtype=np.int32)
    predicted_np = np.array(predicted, dtype=np.int32)
    mae = float(np.mean(np.abs(predicted_np - expected_np)))
    exact = float(np.mean(predicted_np == expected_np))
    return {
        "count": int(len(expected)),
        "mae": round(mae, 4),
        "exact_match_rate": round(exact, 4),
        "min": int(predicted_np.min()),
        "max": int(predicted_np.max()),
    }


def summarize_by_split(rows: list[dict], prediction_key: str) -> dict:
    grouped_expected: dict[str, list[int]] = {}
    grouped_predicted: dict[str, list[int]] = {}
    for row in rows:
        split = row.get("split") or "unspecified"
        grouped_expected.setdefault(split, []).append(int(row["expected_count"]))
        grouped_predicted.setdefault(split, []).append(int(row[prediction_key]))
    return {split: summarize(grouped_expected[split], grouped_predicted[split]) for split in sorted(grouped_expected)}


def knn_predict_batch(x_train: np.ndarray, y_train: np.ndarray, x_eval: np.ndarray, k: int) -> np.ndarray:
    k = max(1, min(k, len(x_train)))
    predictions: list[float] = []
    for vector in x_eval:
        distances = np.sum((x_train - vector) ** 2, axis=1)
        nearest = np.argpartition(distances, k - 1)[:k]
        predictions.append(float(np.mean(y_train[nearest])))
    return np.array(predictions, dtype=np.float32)


def main() -> None:
    args = parse_args()
    dataset_csv = Path(args.dataset_csv).resolve()
    entries = load_count_dataset(dataset_csv)

    repo_root = Path(__file__).resolve().parents[4]
    api_root = repo_root / "apps" / "api"
    sys.path.insert(0, str(api_root))
    from app.integrations.opencv_counter import OpenCVImageCounter

    opencv_counter = OpenCVImageCounter()
    model_artifact = None
    if args.model:
        model_path = Path(args.model).resolve()
        with model_path.open("rb") as file:
            model_artifact = pickle.load(file)

    rows = []
    expected = []
    opencv_predictions = []
    ml_predictions = []
    has_ml = bool(model_artifact)

    ml_feature_matrix = None
    if has_ml:
        image_size = int(model_artifact["image_size"])
        ml_feature_matrix = np.stack([extract_features(entry.image_path, image_size=image_size) for entry in entries], axis=0)
        ml_raw = knn_predict_batch(
            x_train=np.array(model_artifact["x_train"], dtype=np.float32),
            y_train=np.array(model_artifact["y_train"], dtype=np.int32),
            x_eval=ml_feature_matrix,
            k=int(model_artifact.get("k", 3)),
        )
        ml_rounded = [round_prediction(value) for value in ml_raw]
    else:
        ml_raw = np.array([], dtype=np.float32)
        ml_rounded = []

    for index, entry in enumerate(entries):
        image_bytes = entry.image_path.read_bytes()
        cv_result = opencv_counter.count_image(image_bytes=image_bytes, mime_type="image/jpeg")
        cv_count = int(cv_result["result_count"])

        row = {
            "image": str(entry.image_path),
            "expected_count": int(entry.count),
            "opencv_count": cv_count,
            "split": entry.split or "unspecified",
        }

        if has_ml:
            ml_count = int(ml_rounded[index])
            ml_raw_value = float(ml_raw[index])
            row["ml_count"] = ml_count
            row["ml_raw"] = round(ml_raw_value, 4)
            ml_predictions.append(ml_count)

        rows.append(row)
        expected.append(int(entry.count))
        opencv_predictions.append(cv_count)

    opencv_summary = summarize(expected, opencv_predictions)
    ml_summary = summarize(expected, ml_predictions) if has_ml else None
    opencv_by_split = summarize_by_split(rows, "opencv_count")
    ml_by_split = summarize_by_split(rows, "ml_count") if has_ml else None

    print("OpenCV summary:", opencv_summary)
    print("OpenCV by split:", opencv_by_split)
    if ml_summary:
        print("Count-ML summary:", ml_summary)
        print("Count-ML by split:", ml_by_split)

    for row in rows:
        if "ml_count" in row:
            print(
                f"{Path(row['image']).name}: expected={row['expected_count']} "
                f"opencv={row['opencv_count']} ml={row['ml_count']} (raw={row['ml_raw']})"
            )
        else:
            print(f"{Path(row['image']).name}: expected={row['expected_count']} opencv={row['opencv_count']}")

    if args.report_json:
        report_path = Path(args.report_json).resolve()
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report = {
            "dataset_csv": str(dataset_csv),
            "opencv": opencv_summary,
            "opencv_by_split": opencv_by_split,
            "ml": ml_summary,
            "ml_by_split": ml_by_split,
            "model_version": str(model_artifact.get("model_version")) if model_artifact else None,
            "trained_at": str(model_artifact.get("trained_at")) if model_artifact else None,
            "rows": rows,
        }
        report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"Report written to: {report_path}")

    if args.require_exact_count >= 0:
        target = int(args.require_exact_count)
        if has_ml:
            ml_exact = all(prediction == target for prediction in ml_predictions)
            if not ml_exact:
                raise SystemExit(f"Exact-count requirement failed for target={target}. ml_exact={ml_exact}")
        else:
            opencv_exact = all(prediction == target for prediction in opencv_predictions)
            if not opencv_exact:
                raise SystemExit(f"Exact-count requirement failed for target={target}. opencv_exact={opencv_exact}")


if __name__ == "__main__":
    main()
