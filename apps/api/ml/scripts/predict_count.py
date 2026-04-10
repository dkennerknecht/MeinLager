from __future__ import annotations

import argparse
from pathlib import Path

from ultralytics import YOLO


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Predict object count for a single image.")
    parser.add_argument("--weights", required=True, help="Path to trained model weights.")
    parser.add_argument("--image", required=True, help="Path to source image.")
    parser.add_argument("--imgsz", type=int, default=1024, help="Inference image size.")
    parser.add_argument("--conf", type=float, default=0.25, help="Confidence threshold.")
    parser.add_argument("--iou", type=float, default=0.7, help="IoU threshold for NMS.")
    parser.add_argument("--device", default="cpu", help="Inference device (cpu, 0, 0,1...).")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    weights_path = Path(args.weights)
    image_path = Path(args.image)
    if not weights_path.exists():
        raise FileNotFoundError(f"Weights not found: {weights_path}")
    if not image_path.exists():
        raise FileNotFoundError(f"Image not found: {image_path}")

    model = YOLO(str(weights_path))
    result = model.predict(
        source=str(image_path),
        imgsz=args.imgsz,
        conf=args.conf,
        iou=args.iou,
        device=args.device,
        verbose=False,
    )[0]
    predicted_count = int(len(result.boxes)) if result.boxes is not None else 0
    confidence_values = []
    if result.boxes is not None and result.boxes.conf is not None:
        confidence_values = [float(value) for value in result.boxes.conf.tolist()]

    print(f"Image: {image_path}")
    print(f"Predicted count: {predicted_count}")
    if confidence_values:
        mean_confidence = sum(confidence_values) / len(confidence_values)
        print(f"Mean confidence: {mean_confidence:.4f}")
        print(f"Min confidence: {min(confidence_values):.4f}")
        print(f"Max confidence: {max(confidence_values):.4f}")


if __name__ == "__main__":
    main()
