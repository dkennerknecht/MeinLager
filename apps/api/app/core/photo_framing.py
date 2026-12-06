from io import BytesIO

import cv2
import numpy as np
from PIL import Image


def frame_product_photo(jpeg: bytes) -> bytes | None:
    """Crop only when a distinct subject can be separated from a plain backdrop."""
    with Image.open(BytesIO(jpeg)) as image:
        width, height = image.size
        scale = min(1.0, 640 / max(width, height))
        w, h = round(width * scale), round(height * scale)
        if min(w, h) < 32:
            return None
        sample = np.asarray(image.resize((w, h), Image.Resampling.BILINEAR).convert("RGB"))
        lab = cv2.cvtColor(cv2.GaussianBlur(sample, (3, 3), 0), cv2.COLOR_RGB2LAB).astype(np.float32)
        rim = max(3, round(min(w, h) * .035))
        border = np.concatenate((lab[:rim].reshape(-1, 3), lab[-rim:].reshape(-1, 3),
                                 lab[:, :rim].reshape(-1, 3), lab[:, -rim:].reshape(-1, 3)))
        background = np.median(border, axis=0)
        noise = float(np.percentile(np.linalg.norm(border - background, axis=1), 93))
        if noise > 27:
            return None
        distance = np.linalg.norm(lab - background, axis=2)
        mask = (distance > max(10, noise * 1.6)).astype(np.uint8)
        mask = cv2.morphologyEx(mask, cv2.MORPH_CLOSE, np.ones((5, 5), np.uint8))
        _, _, components, _ = cv2.connectedComponentsWithStats(mask)
        keep = [entry[:4] for entry in components[1:] if entry[4] >= max(18, w * h * .00035)]
        if not keep:
            return None
        left, top = min(b[0] for b in keep), min(b[1] for b in keep)
        right, bottom = max(b[0] + b[2] for b in keep), max(b[1] + b[3] for b in keep)
        if left <= rim or top <= rim or right >= w - rim or bottom >= h - rim:
            return None
        subject_w, subject_h = right - left, bottom - top
        if max(subject_w, subject_h) / max(w, h) >= .78:
            return None
        margin = max(7, round(max(subject_w, subject_h) * .16))
        # A square is useful for tall or narrow parts and keeps thumbnails consistent.
        side = max(subject_w, subject_h) + 2 * margin
        crop_w, crop_h = min(side, w), min(side, h)
        x = max(0, min(w - crop_w, (left + right - crop_w) // 2))
        y = max(0, min(h - crop_h, (top + bottom - crop_h) // 2))
        if crop_w * crop_h > w * h * .84 or not (x <= left < right <= x + crop_w and y <= top < bottom <= y + crop_h):
            return None
        bounds = (round(x / scale), round(y / scale), round((x + crop_w) / scale), round((y + crop_h) / scale))
        output = BytesIO()
        image.crop(bounds).save(output, "JPEG", quality=91, optimize=True)
        return output.getvalue()
