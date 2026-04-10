from __future__ import annotations

import argparse
from dataclasses import dataclass, field
from pathlib import Path

import cv2


SUPPORTED_IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp"}
WINDOW_NAME = "YOLO Label Annotator"


@dataclass
class AnnotatorState:
    image: object
    image_w: int
    image_h: int
    boxes: list[tuple[int, int, int, int]] = field(default_factory=list)
    drawing: bool = False
    start_x: int = 0
    start_y: int = 0
    current_x: int = 0
    current_y: int = 0


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser(description="Manual YOLO bbox annotator.")
    parser.add_argument("--dataset-root", default="apps/api/ml/datasets/meinlager-items", help="Dataset root.")
    parser.add_argument(
        "--split",
        default="train",
        choices=["train", "val", "test"],
        help="Dataset split to annotate.",
    )
    parser.add_argument("--class-id", type=int, default=0, help="Class id for all boxes.")
    parser.add_argument("--start-index", type=int, default=0, help="Start at this index in sorted file list.")
    return parser.parse_args()


def clamp(value: int, lower: int, upper: int) -> int:
    return max(lower, min(upper, value))


def normalize_box(x1: int, y1: int, x2: int, y2: int, w: int, h: int) -> tuple[float, float, float, float]:
    box_w = max(1, x2 - x1)
    box_h = max(1, y2 - y1)
    cx = x1 + (box_w / 2.0)
    cy = y1 + (box_h / 2.0)
    return cx / w, cy / h, box_w / w, box_h / h


def denormalize_box(cx: float, cy: float, bw: float, bh: float, w: int, h: int) -> tuple[int, int, int, int]:
    box_w = int(round(bw * w))
    box_h = int(round(bh * h))
    center_x = int(round(cx * w))
    center_y = int(round(cy * h))
    x1 = clamp(center_x - (box_w // 2), 0, w - 1)
    y1 = clamp(center_y - (box_h // 2), 0, h - 1)
    x2 = clamp(x1 + box_w, 1, w)
    y2 = clamp(y1 + box_h, 1, h)
    return x1, y1, x2, y2


def read_existing_labels(label_path: Path, image_w: int, image_h: int) -> list[tuple[int, int, int, int]]:
    if not label_path.exists():
        return []
    boxes: list[tuple[int, int, int, int]] = []
    for raw_line in label_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line:
            continue
        parts = line.split()
        if len(parts) != 5:
            continue
        try:
            _, cx, cy, bw, bh = parts
            box = denormalize_box(float(cx), float(cy), float(bw), float(bh), image_w, image_h)
            boxes.append(box)
        except ValueError:
            continue
    return boxes


def save_labels(label_path: Path, boxes: list[tuple[int, int, int, int]], class_id: int, image_w: int, image_h: int) -> None:
    lines: list[str] = []
    for x1, y1, x2, y2 in boxes:
        cx, cy, bw, bh = normalize_box(x1, y1, x2, y2, image_w, image_h)
        lines.append(f"{class_id} {cx:.6f} {cy:.6f} {bw:.6f} {bh:.6f}")
    label_path.parent.mkdir(parents=True, exist_ok=True)
    label_path.write_text("\n".join(lines) + ("\n" if lines else ""), encoding="utf-8")


def draw_ui(state: AnnotatorState, image_name: str, idx: int, total: int) -> object:
    canvas = state.image.copy()
    for i, (x1, y1, x2, y2) in enumerate(state.boxes, start=1):
        cv2.rectangle(canvas, (x1, y1), (x2, y2), (80, 220, 120), 2)
        cv2.putText(
            canvas,
            str(i),
            (x1 + 4, max(18, y1 - 6)),
            cv2.FONT_HERSHEY_SIMPLEX,
            0.6,
            (80, 220, 120),
            2,
            cv2.LINE_AA,
        )

    if state.drawing:
        x1 = min(state.start_x, state.current_x)
        y1 = min(state.start_y, state.current_y)
        x2 = max(state.start_x, state.current_x)
        y2 = max(state.start_y, state.current_y)
        cv2.rectangle(canvas, (x1, y1), (x2, y2), (255, 200, 80), 2)

    help_text = (
        f"[{idx + 1}/{total}] {image_name} | boxes: {len(state.boxes)} | "
        "drag:left draw, right/`u` undo, `d` clear, `n`/enter next, `p` prev, `q` quit"
    )
    cv2.rectangle(canvas, (0, 0), (state.image_w, 38), (16, 16, 16), -1)
    cv2.putText(canvas, help_text, (10, 25), cv2.FONT_HERSHEY_SIMPLEX, 0.52, (230, 230, 230), 1, cv2.LINE_AA)
    return canvas


def build_mouse_handler(state: AnnotatorState):
    def on_mouse(event: int, x: int, y: int, _flags: int, _param: object) -> None:
        x = clamp(x, 0, state.image_w - 1)
        y = clamp(y, 0, state.image_h - 1)

        if event == cv2.EVENT_LBUTTONDOWN:
            state.drawing = True
            state.start_x = x
            state.start_y = y
            state.current_x = x
            state.current_y = y
            return

        if event == cv2.EVENT_MOUSEMOVE and state.drawing:
            state.current_x = x
            state.current_y = y
            return

        if event == cv2.EVENT_LBUTTONUP and state.drawing:
            state.drawing = False
            x1 = min(state.start_x, x)
            y1 = min(state.start_y, y)
            x2 = max(state.start_x, x)
            y2 = max(state.start_y, y)
            if (x2 - x1) >= 4 and (y2 - y1) >= 4:
                state.boxes.append((x1, y1, x2, y2))
            return

        if event == cv2.EVENT_RBUTTONDOWN and state.boxes:
            state.boxes.pop()

    return on_mouse


def list_images(image_dir: Path) -> list[Path]:
    return sorted(
        [
            path
            for path in image_dir.rglob("*")
            if path.is_file() and path.suffix.lower() in SUPPORTED_IMAGE_EXTENSIONS
        ]
    )


def run() -> None:
    args = parse_args()
    dataset_root = Path(args.dataset_root).resolve()
    image_dir = dataset_root / "images" / args.split
    label_dir = dataset_root / "labels" / args.split

    if not image_dir.exists():
        raise FileNotFoundError(f"Image directory not found: {image_dir}")

    images = list_images(image_dir)
    if not images:
        raise ValueError(f"No images found in: {image_dir}")

    idx = clamp(args.start_index, 0, len(images) - 1)
    cv2.namedWindow(WINDOW_NAME, cv2.WINDOW_NORMAL)

    while 0 <= idx < len(images):
        image_path = images[idx]
        image = cv2.imread(str(image_path), cv2.IMREAD_COLOR)
        if image is None:
            print(f"Skipping unreadable image: {image_path}")
            idx += 1
            continue

        image_h, image_w = image.shape[:2]
        rel_image = image_path.relative_to(image_dir)
        label_path = label_dir / rel_image.with_suffix(".txt")
        state = AnnotatorState(
            image=image,
            image_w=image_w,
            image_h=image_h,
            boxes=read_existing_labels(label_path, image_w, image_h),
        )
        cv2.setMouseCallback(WINDOW_NAME, build_mouse_handler(state))

        while True:
            canvas = draw_ui(state, str(rel_image), idx, len(images))
            cv2.imshow(WINDOW_NAME, canvas)
            key = cv2.waitKey(20) & 0xFF

            if key in (13, ord("n")):
                save_labels(label_path, state.boxes, args.class_id, image_w, image_h)
                idx += 1
                break
            if key == ord("p"):
                save_labels(label_path, state.boxes, args.class_id, image_w, image_h)
                idx -= 1
                break
            if key in (27, ord("q")):
                save_labels(label_path, state.boxes, args.class_id, image_w, image_h)
                cv2.destroyAllWindows()
                print("Annotation stopped by user.")
                return
            if key in (8, ord("u")) and state.boxes:
                state.boxes.pop()
            if key == ord("d"):
                state.boxes.clear()

    cv2.destroyAllWindows()
    print("Annotation completed.")


if __name__ == "__main__":
    run()
