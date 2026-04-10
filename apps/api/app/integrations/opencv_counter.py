from __future__ import annotations

import cv2
import numpy as np


class OpenCVImageCounter:
    def count_image(self, image_bytes: bytes, mime_type: str) -> dict:
        buffer = np.frombuffer(image_bytes, dtype=np.uint8)
        image = cv2.imdecode(buffer, cv2.IMREAD_COLOR)
        if image is None:
            raise ValueError("Unable to decode image.")

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        blurred = cv2.GaussianBlur(gray, (5, 5), 0)
        _, thresholded = cv2.threshold(blurred, 0, 255, cv2.THRESH_BINARY_INV + cv2.THRESH_OTSU)

        kernel = np.ones((3, 3), dtype=np.uint8)
        opened = cv2.morphologyEx(thresholded, cv2.MORPH_OPEN, kernel, iterations=1)
        mask = cv2.morphologyEx(opened, cv2.MORPH_CLOSE, kernel, iterations=1)

        contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
        image_h, image_w = mask.shape[:2]
        image_area = float(image_h * image_w)
        min_area = max(24.0, min(48.0, image_area * 0.00008))
        max_area = image_area * 0.05

        candidate_count = 0
        accepted_count = 0
        for contour in contours:
            area = float(cv2.contourArea(contour))
            if area < min_area or area > max_area:
                continue
            candidate_count += 1
            x, y, width, height = cv2.boundingRect(contour)
            if width < 3 or height < 3:
                continue
            aspect_ratio = max(width, height) / max(1.0, float(min(width, height)))
            if aspect_ratio > 10.0:
                continue
            accepted_count += 1

        total_contours = len(contours)
        acceptance_ratio = (accepted_count / candidate_count) if candidate_count else 1.0
        confidence = round(max(0.2, min(0.95, 0.35 + (0.6 * acceptance_ratio))), 4)

        return {
            "result_count": accepted_count,
            "confidence": confidence,
            "grouped_result_json": {
                "provider": "opencv",
                "mime_type": mime_type,
                "bytes": len(image_bytes),
                "thresholding": "otsu",
            },
            "notes": "Deterministic OpenCV contour counting.",
            "raw_provider_response_json": {
                "provider": "opencv",
                "image_width": image_w,
                "image_height": image_h,
                "min_area": min_area,
                "max_area": max_area,
                "total_contours": total_contours,
                "candidate_count": candidate_count,
                "accepted_count": accepted_count,
                "acceptance_ratio": round(acceptance_ratio, 4),
            },
        }
