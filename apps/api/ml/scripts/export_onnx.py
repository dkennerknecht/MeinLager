from __future__ import annotations

import argparse
from pathlib import Path

from ultralytics import YOLO


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Export a trained YOLO checkpoint to ONNX.")
    parser.add_argument("--weights", required=True, help="Path to trained model weights (best.pt).")
    parser.add_argument("--imgsz", type=int, default=1024, help="Export image size.")
    parser.add_argument("--opset", type=int, default=12, help="ONNX opset.")
    parser.add_argument("--simplify", action="store_true", help="Enable graph simplification.")
    parser.add_argument("--half", action="store_true", help="Export FP16 model where supported.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    weights_path = Path(args.weights)
    if not weights_path.exists():
        raise FileNotFoundError(f"Weights not found: {weights_path}")

    model = YOLO(str(weights_path))
    exported_path = model.export(
        format="onnx",
        imgsz=args.imgsz,
        opset=args.opset,
        simplify=args.simplify,
        half=args.half,
    )
    print(f"ONNX export completed: {exported_path}")


if __name__ == "__main__":
    main()
