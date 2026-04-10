from __future__ import annotations

import argparse
import json
from pathlib import Path

import yaml
from ultralytics import YOLO


SUPPORTED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Evaluate absolute count quality for a trained YOLO model.")
    parser.add_argument("--weights", required=True, help="Path to trained model weights (best.pt).")
    parser.add_argument("--data", default="apps/api/ml/config/dataset.example.yaml", help="Path to YOLO data yaml.")
    parser.add_argument("--split", default="test", choices=["train", "val", "test"], help="Dataset split to evaluate.")
    parser.add_argument("--imgsz", type=int, default=1024, help="Inference image size.")
    parser.add_argument("--conf", type=float, default=0.25, help="Confidence threshold.")
    parser.add_argument("--iou", type=float, default=0.7, help="IoU threshold for NMS.")
    parser.add_argument("--device", default="cpu", help="Inference device (cpu, 0, 0,1...).")
    parser.add_argument("--report-json", default="", help="Optional output path for JSON report.")
    return parser.parse_args()


def load_data_config(path: Path) -> dict:
    with path.open("r", encoding="utf-8") as file:
        data = yaml.safe_load(file)
    if not isinstance(data, dict):
        raise ValueError(f"Invalid dataset yaml: {path}")
    return data


def resolve_split_dirs(data_yaml: Path, data_config: dict, split: str) -> tuple[Path, Path]:
    base_path = Path(data_config.get("path", "."))
    if not base_path.is_absolute():
        base_path = (data_yaml.parent / base_path).resolve()
    image_dir = base_path / str(data_config.get(split, f"images/{split}"))
    label_dir = base_path / "labels" / split
    return image_dir, label_dir


def gt_count_from_label(label_path: Path) -> int:
    if not label_path.exists():
        return 0
    return len([line for line in label_path.read_text(encoding="utf-8").splitlines() if line.strip()])


def list_images(image_dir: Path) -> list[Path]:
    return sorted(
        [
            path
            for path in image_dir.rglob("*")
            if path.is_file() and path.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS
        ]
    )


def main() -> None:
    args = parse_args()
    weights_path = Path(args.weights)
    data_yaml = Path(args.data)
    if not weights_path.exists():
        raise FileNotFoundError(f"Weights not found: {weights_path}")
    if not data_yaml.exists():
        raise FileNotFoundError(f"Data config not found: {data_yaml}")

    data_config = load_data_config(data_yaml)
    image_dir, label_dir = resolve_split_dirs(data_yaml, data_config, args.split)
    if not image_dir.exists():
        raise FileNotFoundError(f"Split image folder not found: {image_dir}")
    label_dir.mkdir(parents=True, exist_ok=True)

    images = list_images(image_dir)
    if not images:
        raise ValueError(f"No images found in: {image_dir}")

    model = YOLO(str(weights_path))
    samples: list[dict] = []
    abs_errors: list[int] = []
    exact_matches = 0
    signed_errors_total = 0

    for image_path in images:
        result = model.predict(
            source=str(image_path),
            imgsz=args.imgsz,
            conf=args.conf,
            iou=args.iou,
            device=args.device,
            verbose=False,
        )[0]
        predicted_count = int(len(result.boxes)) if result.boxes is not None else 0
        label_path = label_dir / f"{image_path.stem}.txt"
        expected_count = gt_count_from_label(label_path)
        error = predicted_count - expected_count

        samples.append(
            {
                "image": str(image_path),
                "expected_count": expected_count,
                "predicted_count": predicted_count,
                "error": error,
            }
        )
        abs_errors.append(abs(error))
        signed_errors_total += error
        if error == 0:
            exact_matches += 1

    total = len(samples)
    mae = sum(abs_errors) / total
    exact_match_rate = exact_matches / total
    mean_bias = signed_errors_total / total
    report = {
        "split": args.split,
        "total_images": total,
        "mae": round(mae, 4),
        "exact_match_rate": round(exact_match_rate, 4),
        "mean_bias": round(mean_bias, 4),
        "samples": samples,
    }

    print("Count evaluation")
    print(f"Split: {args.split}")
    print(f"Images: {total}")
    print(f"MAE: {report['mae']}")
    print(f"Exact match rate: {report['exact_match_rate']}")
    print(f"Mean bias: {report['mean_bias']}")

    if args.report_json:
        report_path = Path(args.report_json)
        report_path.parent.mkdir(parents=True, exist_ok=True)
        report_path.write_text(json.dumps(report, indent=2), encoding="utf-8")
        print(f"Report written to: {report_path}")


if __name__ == "__main__":
    main()
