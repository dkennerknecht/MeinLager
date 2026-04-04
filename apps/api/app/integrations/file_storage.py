from pathlib import Path
from uuid import uuid4


class LocalFileStorage:
    def __init__(self, root: str) -> None:
        self.root = Path(root)
        self.root.mkdir(parents=True, exist_ok=True)

    def save_bytes(self, subdir: str, original_name: str, content: bytes) -> tuple[str, str]:
        folder = self.root / subdir
        folder.mkdir(parents=True, exist_ok=True)
        extension = Path(original_name).suffix.lower()
        file_name = f"{uuid4().hex}{extension}"
        destination = folder / file_name
        destination.write_bytes(content)
        return file_name, str(destination.relative_to(self.root))
