from datetime import UTC, datetime, timedelta
from io import BytesIO
from uuid import uuid4

from PIL import Image

from app.core.config import settings
from app.integrations.item_photo_openai import PhotoEditProviderError
from app.models.media import ItemImageEdit
from app.services import item_photo_edits
from conftest import TestingSessionLocal


def _image(color: str) -> bytes:
    buf = BytesIO()
    photo = Image.new("RGB", (72, 54), color)
    exif = Image.Exif()
    exif[305] = "test private metadata"
    photo.save(buf, "JPEG", exif=exif)
    return buf.getvalue()


def _upload(client, content: bytes):
    item = client.post("/api/v1/items", json={"name": "Widerstand", "unit": "pcs"}).json()
    response = client.post(f"/api/v1/items/{item['id']}/images", files={"files": ("original.jpg", content, "image/jpeg")})
    assert response.status_code == 200
    image = response.json()[0]
    return f"/api/v1/items/{item['id']}/images/{image['id']}/ai-edit", image


def test_original_is_unchanged_and_result_is_separate(writer_client, monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", "test")
    monkeypatch.setattr(item_photo_edits, "SessionLocal", TestingSessionLocal)
    original = _image("blue")
    endpoint, photo = _upload(writer_client, original)
    assert writer_client.get(endpoint).json() == {
        "available": True, "status": "not_started", "edited_url": None, "error": None,
    }

    calls = []

    def fake_openai(source, model):
        assert not Image.open(BytesIO(source)).getexif()
        calls.append(model)
        return _image("red")

    monkeypatch.setattr(item_photo_edits, "edit_item_photo", fake_openai)
    queued = writer_client.post(endpoint)
    assert queued.status_code == 202
    assert queued.json()["status"] == "queued"
    assert writer_client.post(endpoint).json() == queued.json()
    assert item_photo_edits.process_next_photo_edit()
    assert not item_photo_edits.process_next_photo_edit()
    ready = writer_client.get(endpoint).json()
    assert ready["status"] == "ready"
    assert writer_client.post(endpoint).json() == ready
    assert len(calls) == 1
    original_url = f"/uploads/{photo['relative_path']}"
    assert original_url != ready["edited_url"]
    assert writer_client.get(original_url).content == original
    variant = writer_client.get(ready["edited_url"])
    assert variant.status_code == 200
    assert variant.headers["content-type"] == "image/jpeg"
    with Image.open(BytesIO(variant.content)) as image:
        assert image.getpixel((0, 0))[0] > 200
        assert not image.getexif()

    assert writer_client.post("/api/v1/auth/logout").status_code == 200
    assert writer_client.get(ready["edited_url"]).status_code == 401
    assert writer_client.post("/api/v1/auth/login", json={"email": "viewer@example.com", "password": "secret"}).status_code == 200
    assert writer_client.get(ready["edited_url"]).status_code == 200
    assert writer_client.post(endpoint).status_code == 403


def test_disabled_and_mismatched_images(writer_client, monkeypatch):
    endpoint, photo = _upload(writer_client, _image("blue"))
    assert writer_client.get(endpoint).json()["available"] is False
    assert writer_client.post(endpoint).status_code == 503
    monkeypatch.setattr(settings, "openai_api_key", "test")
    other_item = str(uuid4())
    assert writer_client.post(f"/api/v1/items/{other_item}/images/{photo['id']}/ai-edit").status_code == 404


def test_failure_retry_and_stale_call(writer_client, monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", "test")
    monkeypatch.setattr(item_photo_edits, "SessionLocal", TestingSessionLocal)
    endpoint, photo = _upload(writer_client, _image("blue"))

    def limit(*_):
        raise PhotoEditProviderError("rate_limited")

    monkeypatch.setattr(item_photo_edits, "edit_item_photo", limit)
    assert writer_client.post(endpoint).status_code == 202
    assert item_photo_edits.process_next_photo_edit()
    failed = writer_client.get(endpoint).json()
    assert failed["status"] == "failed"
    assert "begrenzt" in failed["error"] and failed["edited_url"] is None

    assert writer_client.post(endpoint).json()["status"] == "queued"
    with TestingSessionLocal() as db:
        edit = db.get(ItemImageEdit, photo["id"])
        edit.status = "processing"
        edit.started_at = datetime.now(UTC) - timedelta(minutes=6)
        db.commit()
    monkeypatch.setattr(item_photo_edits, "edit_item_photo", lambda *_: AssertionError("Unexpected provider call"))
    assert item_photo_edits.process_next_photo_edit()
    assert "unterbrochen" in writer_client.get(endpoint).json()["error"]
