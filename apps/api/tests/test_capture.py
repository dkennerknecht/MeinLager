from io import BytesIO
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sqlalchemy import func, select

from app.core.config import settings
from app.integrations.capture_vision import PhotoIdentification
from app.main import app
from app.models.capture_draft import CaptureDraft
from app.models.item import Item
from app.models.stock import StockMovement
from app.models.storage import ItemStorageAssignment, StorageBin, StorageDrawer, StorageLocation, StorageShelf
from app.services import capture_worker
from conftest import TestingSessionLocal


ROOT = "/api/v1/capture"


@pytest.fixture
def capture_target(db_session):
    location = StorageLocation(name="Werkstatt")
    db_session.add(location)
    db_session.flush()
    shelf = StorageShelf(code="A", location_id=location.id)
    db_session.add(shelf)
    db_session.flush()
    drawer = StorageDrawer(code="B", shelf_id=shelf.id)
    db_session.add(drawer)
    db_session.commit()
    return drawer


def photo(fmt="JPEG"):
    stream = BytesIO()
    image = Image.new("RGB", (40, 20), color="#ca8830")
    exif = Image.Exif()
    exif[274] = 6
    image.save(stream, format=fmt, exif=exif)
    return stream.getvalue()


def capture(client, target, *, draft_id=None, data=None, analyze=True, kind="drawer"):
    return client.post(f"{ROOT}/drafts", data={
        "draft_id": draft_id or str(uuid4()), "target_kind": kind, "target_id": target, "analyze": str(analyze),
    }, files={"photo": ("image.heic", data if data is not None else photo(), "image/heic")})


def test_series_stays_on_target_and_publish_is_idempotent(writer_client, db_session, capture_target):
    target = writer_client.get(f"{ROOT}/targets/drawer/{capture_target.id}").json()
    assert target["label"] == "Werkstatt / A / Schublade B"
    capture_id = str(uuid4())
    first = capture(writer_client, target["id"], draft_id=capture_id)
    assert first.status_code == 201
    assert capture(writer_client, target["id"], draft_id=capture_id).json()["id"] == capture_id
    second = capture(writer_client, target["id"], data=photo("HEIF"))
    assert second.status_code == 201
    page = writer_client.get(f"{ROOT}/drafts").json()
    assert len(page["drafts"]) == 2 and not page["ai_available"]
    assert all(draft["target"] == target for draft in page["drafts"])
    assert db_session.scalar(select(func.count(Item.id))) == 0

    media = writer_client.get(first.json()["photo_url"])
    assert media.headers["content-type"] == "image/jpeg"
    assert media.headers["cache-control"] == "private, no-store"
    with Image.open(BytesIO(media.content)) as normalized:
        assert normalized.size == (20, 40)
        assert not normalized.getexif()

    endpoint = f"{ROOT}/drafts/{capture_id}/publish"
    assert writer_client.post(endpoint, json={"title": "   "}).status_code == 422
    published = writer_client.post(endpoint, json={"title": " Klemme "})
    assert published.status_code == 200
    assert writer_client.post(endpoint, json={"title": "Retry"}).json() == published.json()
    item_id = published.json()["item_id"]
    result = writer_client.get(f"/api/v1/items/{item_id}").json()
    assert result["name"] == "Klemme" and result["current_stock"] == 0
    assert writer_client.get(f'/uploads/{result["images"][0]["relative_path"]}').status_code == 200
    assignment = db_session.scalar(select(ItemStorageAssignment).where(ItemStorageAssignment.item_id == item_id))
    assert (assignment.drawer_id, assignment.shelf_id) == (capture_target.id, capture_target.shelf_id)
    assert [draft["id"] for draft in writer_client.get(f"{ROOT}/drafts").json()["drafts"]] == [second.json()["id"]]
    assert writer_client.get(first.json()["photo_url"]).status_code == 404


def test_permissions_and_discard(writer_client, capture_target):
    draft = capture(writer_client, capture_target.shelf_id, kind="shelf").json()
    with TestClient(app) as other:
        assert other.get(draft["photo_url"]).status_code == 401
        assert other.post("/api/v1/auth/login", json={"email": "viewer@example.com", "password": "secret"}).status_code == 200
        assert other.get(f"{ROOT}/drafts").status_code == 403
        assert other.get(draft["photo_url"]).status_code == 404
        assert other.post("/api/v1/auth/login", json={"email": "admin@example.com", "password": "secret"}).status_code == 200
        assert other.get(f"{ROOT}/drafts").json()["drafts"] == []
        assert other.get(draft["photo_url"]).status_code == 404
        assert other.post(f"{ROOT}/drafts/{draft['id']}/publish", json={"title": "Wrong owner"}).status_code == 404
        assert other.delete(f"{ROOT}/drafts/{draft['id']}").status_code == 404
    assert writer_client.delete(f"{ROOT}/drafts/{draft['id']}").status_code == 200
    assert writer_client.get(draft["photo_url"]).status_code == 404
    assert not list((settings.upload_root / "capture").glob("*/*.jpg"))


def test_failed_capture_is_not_persisted(writer_client, capture_target, monkeypatch):
    assert capture(writer_client, capture_target.id, data=b"not an image").status_code == 422
    assert capture(writer_client, str(uuid4())).status_code == 404
    monkeypatch.setattr(settings, "max_upload_size_mb", 0)
    assert capture(writer_client, capture_target.id).status_code == 413
    assert writer_client.get(f"{ROOT}/drafts").json()["drafts"] == []


@pytest.mark.parametrize(("suggestion", "status"), [("Verbindungsklemme", "suggested"), (None, "unknown"), (RuntimeError, "failed")])
def test_durable_worker_outcomes(writer_client, capture_target, monkeypatch, suggestion, status):
    monkeypatch.setattr(settings, "openai_api_key", "test")
    monkeypatch.setattr(capture_worker, "SessionLocal", TestingSessionLocal)

    def provider(data, details):
        assert data[:3] == b"\xff\xd8\xff"
        assert details == []
        if suggestion is RuntimeError:
            raise RuntimeError("unavailable")
        return PhotoIdentification(title=suggestion, description=None)

    monkeypatch.setattr(capture_worker, "suggest_capture_details", provider)
    draft = capture(writer_client, capture_target.id).json()
    skipped = capture(writer_client, capture_target.id, analyze=False).json()
    assert draft["suggestion_status"] == "queued" and skipped["suggestion_status"] == "disabled"
    assert capture_worker.process_next_capture()
    assert not capture_worker.process_next_capture()
    with TestingSessionLocal() as db:
        stored = db.get(CaptureDraft, draft["id"])
        assert stored.suggestion_status == status
        assert stored.suggested_title == (suggestion if status == "suggested" else None)
    assert writer_client.get(draft["photo_url"]).status_code == 200


def test_detail_photo_requeues_suggestion_and_publishes_after_main_photo(writer_client, capture_target, monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", "test")
    monkeypatch.setattr(capture_worker, "SessionLocal", TestingSessionLocal)
    seen = []

    def provider(main, details):
        seen.append((main, details))
        return PhotoIdentification(title="Spannungsregler", description="IN: 4,5-28 V\nOUT: 3,3 V / 3 A" if details else None)

    monkeypatch.setattr(capture_worker, "suggest_capture_details", provider)
    draft = capture(writer_client, capture_target.id).json()
    assert capture_worker.process_next_capture()
    path = f"{ROOT}/drafts/{draft['id']}"
    photo_id = str(uuid4())
    request = {"data": {"photo_id": photo_id}, "files": {"photo": ("label.heic", photo("HEIF"), "image/heic")}}
    response = writer_client.post(f"{path}/details", **request)
    assert response.status_code == 201
    data = response.json()
    assert data["suggestion_status"] == "queued"
    assert len(data["detail_photo_urls"]) == 1
    assert writer_client.post(f"{path}/details", **request).json()["detail_photo_urls"] == data["detail_photo_urls"]
    detail_url, = data["detail_photo_urls"]
    assert writer_client.get(detail_url).status_code == 200
    with TestClient(app) as other:
        assert other.get(detail_url).status_code == 401
        other.post("/api/v1/auth/login", json={"email": "admin@example.com", "password": "secret"})
        assert other.get(detail_url).status_code == 404
        assert other.post(f"{path}/details", **request).status_code == 404
    assert capture_worker.process_next_capture()
    assert seen[-1][1] == [writer_client.get(detail_url).content]
    review, = writer_client.get(f"{ROOT}/drafts").json()["drafts"]
    assert "3,3 V" in review["suggested_description"]
    result = writer_client.post(f"{path}/publish", json={"title": "Spannungsregler", "description": "OUT: 3,3 V / 3 A"})
    assert result.status_code == 200
    assert writer_client.post(f"{path}/details", **request).status_code == 409
    item = writer_client.get(f"/api/v1/items/{result.json()['item_id']}").json()
    assert item["description"] == "OUT: 3,3 V / 3 A"
    assert [image["position"] for image in item["images"]] == [0, 1]
    assert [image["original_name"] for image in item["images"]] == ["Aufnahme.jpg", "Detailfoto 1.jpg"]
    assert writer_client.get(detail_url).status_code == 404


def test_detail_upload_respects_limit_and_opt_out(writer_client, capture_target, monkeypatch):
    monkeypatch.setattr(settings, "openai_api_key", "test")
    monkeypatch.setattr(settings, "max_item_images_per_item", 2)
    draft = capture(writer_client, capture_target.id, analyze=False).json()
    path = f"{ROOT}/drafts/{draft['id']}"
    def upload():
        return writer_client.post(f"{path}/details", data={"photo_id": str(uuid4())}, files={"photo": ("detail.jpg", photo(), "image/jpeg")})
    added = upload().json()
    assert added["suggestion_status"] == "disabled"
    assert upload().status_code == 409
    assert writer_client.delete(path).status_code == 200
    assert writer_client.get(added["detail_photo_urls"][0]).status_code == 404
    assert not list((settings.upload_root / "capture").glob("*/*.jpg"))


def test_capture_fields_bin_and_initial_stock_are_saved_once(writer_client, capture_target, db_session):
    correct = StorageBin(drawer_id=capture_target.id, code="1")
    other = StorageBin(shelf_id=capture_target.shelf_id, code="2")
    db_session.add_all([correct, other])
    db_session.commit()
    target = writer_client.get(f"{ROOT}/targets/drawer/{capture_target.id}").json()
    assert target["bins"] == [{"id": correct.id, "label": "1"}]
    draft = capture(writer_client, capture_target.id).json()
    path = f"{ROOT}/drafts/{draft['id']}"
    entry = {"title": "Kippschalter", "article_number": "SW-04", "manufacturer": "Beispiel", "bin_id": correct.id, "quantity": 4}
    assert writer_client.put(f"{path}/entry", json=entry).status_code == 200
    assert writer_client.get(path).json()["entry"]["quantity"] == 4
    assert db_session.scalar(select(func.count(Item.id))) == 0
    assert writer_client.post(f"{path}/publish", json={**entry, "bin_id": other.id}).status_code == 422
    assert writer_client.post(f"{path}/publish", json={**entry, "quantity": 1.5}).status_code == 422
    result = writer_client.post(f"{path}/publish", json=entry)
    assert result.status_code == 200
    assert writer_client.post(f"{path}/publish", json={**entry, "quantity": 9}).json() == result.json()
    item_id = result.json()["item_id"]
    item = writer_client.get(f"/api/v1/items/{item_id}").json()
    assert (item["article_number"], item["manufacturer"], item["current_stock"], item["storage"]["bin"]["id"]) == ("SW-04", "Beispiel", 4, correct.id)
    assert db_session.scalar(select(func.count(StockMovement.id)).where(StockMovement.item_id == item_id)) == 1
    assert writer_client.get("/api/v1/items/page?q=SW-04").json()["total"] == 1


def test_count_photo_only_returns_a_suggestion(writer_client, capture_target, monkeypatch):
    from app.routers.capture import OpenAIImageCounter

    monkeypatch.setattr(settings, "openai_api_key", "test")
    monkeypatch.setattr(OpenAIImageCounter, "count_image", lambda self, data, mime, *, item_name: {
        "result_count": 4 if item_name == "Schalter" else None,
    })
    draft = capture(writer_client, capture_target.id, analyze=False).json()
    path = f"{ROOT}/drafts/{draft['id']}"
    response = writer_client.post(path + "/count", data={"item_name": "Schalter"}, files={"photo": ("count.jpg", photo(), "image/jpeg")})
    assert response.json() == {"quantity": 4}
    assert writer_client.get(path).json()["entry"] is None
    assert writer_client.get(path).json()["detail_photo_urls"] == []
