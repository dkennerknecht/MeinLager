from __future__ import annotations

import argparse
import csv
from pathlib import Path


SUPPORTED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Build image,count CSV with one constant count per image.")
    parser.add_argument("--image-dir", required=True, help="Directory that contains images.")
    parser.add_argument("--output", required=True, help="Output CSV path.")
    parser.add_argument("--count", type=int, required=True, help="Constant count value to assign to every image.")
    parser.add_argument(
        "--glob",
        default="*",
        help="Optional glob pattern inside image-dir (example: IMG_84*.HEIC.jpg).",
    )
    parser.add_argument(
        "--with-split",
        action="store_true",
        help="Include split column and assign all rows to train.",
    )
    parser.add_argument("--id-start", type=int, default=-1, help="Optional numeric id start (inclusive).")
    parser.add_argument("--id-end", type=int, default=-1, help="Optional numeric id end (inclusive).")
    parser.add_argument(
        "--name-template",
        default="IMG_{id}.HEIC.jpg",
        help="Filename template for --id-start/--id-end mode.",
    )
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    if args.count < 0:
        raise ValueError("--count must be >= 0")

    image_dir = Path(args.image_dir).resolve()
    output_path = Path(args.output).resolve()
    if not image_dir.exists():
        raise FileNotFoundError(f"Image directory not found: {image_dir}")

    if args.id_start >= 0 or args.id_end >= 0:
        if args.id_start < 0 or args.id_end < 0:
            raise ValueError("--id-start and --id-end must be set together.")
        if args.id_end < args.id_start:
            raise ValueError("--id-end must be >= --id-start.")
        images = []
        for identifier in range(args.id_start, args.id_end + 1):
            filename = args.name_template.format(id=identifier)
            path = image_dir / filename
            if not path.exists():
                raise FileNotFoundError(f"Image not found: {path}")
            if path.suffix.lower() not in SUPPORTED_IMAGE_EXTENSIONS:
                raise ValueError(f"Unsupported image extension: {path.suffix}")
            images.append(path)
    else:
        images = sorted(
            [
                path
                for path in image_dir.glob(args.glob)
                if path.is_file() and path.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS
            ]
        )
    if not images:
        raise ValueError(f"No images found in {image_dir} using glob '{args.glob}'.")

    output_path.parent.mkdir(parents=True, exist_ok=True)
    with output_path.open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file)
        if args.with_split:
            writer.writerow(["image_path", "count", "split"])
        else:
            writer.writerow(["image_path", "count"])
        for image_path in images:
            relative = str(image_path)
            if args.with_split:
                writer.writerow([relative, args.count, "train"])
            else:
                writer.writerow([relative, args.count])

    print(f"Wrote {len(images)} rows to {output_path}")


if __name__ == "__main__":
    main()
