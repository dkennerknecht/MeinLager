from __future__ import annotations

import argparse
from pathlib import Path

from ultralytics import YOLO


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Train a local YOLO model for item counting.")
    parser.add_argument("--data", default="apps/api/ml/config/dataset.example.yaml", help="Path to YOLO data yaml.")
    parser.add_argument("--model", default="yolov8n.pt", help="Base model checkpoint.")
    parser.add_argument("--epochs", type=int, default=150, help="Number of epochs.")
    parser.add_argument("--imgsz", type=int, default=1024, help="Training image size.")
    parser.add_argument("--batch", type=int, default=16, help="Batch size.")
    parser.add_argument("--project", default="apps/api/ml/runs", help="Training output folder.")
    parser.add_argument("--name", default="item-counter", help="Training run name.")
    parser.add_argument("--device", default="cpu", help="Training device (cpu, 0, 0,1...).")
    parser.add_argument("--workers", type=int, default=4, help="Dataloader workers.")
    parser.add_argument("--patience", type=int, default=40, help="Early stopping patience.")
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    data_path = Path(args.data)
    if not data_path.exists():
        raise FileNotFoundError(f"Data config not found: {data_path}")

    project_dir = Path(args.project)
    project_dir.mkdir(parents=True, exist_ok=True)

    model = YOLO(args.model)
    results = model.train(
        data=str(data_path),
        epochs=args.epochs,
        imgsz=args.imgsz,
        batch=args.batch,
        project=str(project_dir),
        name=args.name,
        device=args.device,
        workers=args.workers,
        patience=args.patience,
        deterministic=True,
    )
    print("Training completed.")
    print(f"Run directory: {results.save_dir}")
    print(f"Best checkpoint: {Path(results.save_dir) / 'weights' / 'best.pt'}")


if __name__ == "__main__":
    main()
