import os
from io import BytesIO
from pathlib import Path

from PIL import Image, ImageOps
from pillow_heif import register_heif_opener

from app.core.config import settings
from app.core.errors import api_error


register_heif_opener(thumbnails=False, depth_images=False, aux_images=False)
_FORMATS = ("JPEG", "PNG", "WEBP", "AVIF", "HEIF")
_MAX_PIXELS = 65_000_000  # Includes iPhone 48 MP stills.


def normalize_capture_photo(data: bytes) -> bytes:
    if not data:
        raise api_error(422, "CAPTURE_PHOTO_EMPTY", "Das Foto ist leer. Bitte neu aufnehmen.")
    if len(data) > settings.max_upload_size_mb * 1024 * 1024:
        raise api_error(413, "CAPTURE_PHOTO_TOO_LARGE", f"Das Foto darf maximal {settings.max_upload_size_mb} MB groß sein.")
    try:
        with Image.open(BytesIO(data), formats=_FORMATS) as image:
            if image.width * image.height > _MAX_PIXELS:
                raise api_error(413, "CAPTURE_PHOTO_TOO_LARGE", "Die Auflösung des Fotos ist zu groß.")
            image.thumbnail((2200, 2200))
            oriented = ImageOps.exif_transpose(image).convert("RGB")
            output = BytesIO()
            oriented.save(output, format="JPEG", quality=88, optimize=True)
            return output.getvalue()
    except Image.DecompressionBombError as error:
        raise api_error(413, "CAPTURE_PHOTO_TOO_LARGE", "Die Auflösung des Fotos ist zu groß.") from error
    except (OSError, ValueError, SyntaxError, EOFError) as error:
        raise api_error(422, "CAPTURE_PHOTO_INVALID", "Das Foto konnte nicht gelesen werden. Bitte neu aufnehmen.") from error


def write_capture_photo(path: Path, data: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("wb") as file:
        file.write(data)
        file.flush()
        os.fsync(file.fileno())
