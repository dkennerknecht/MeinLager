from io import BytesIO
from pathlib import Path
import pickle
import time
from datetime import UTC, datetime

from sqlalchemy import select

from app.core.config import settings
from app.models.backup import BackupOperationLock, BackupSnapshotKind
from app.core.security import hash_password, normalize_email
from app.models.role import Role, UserRole
from app.models.user import User
from app.services.backup_restore_service import BackupRestoreService


def create_item(client):
    meta = client.get("/api/v1/meta").json()
    response = client.post(
        "/api/v1/items",
        json={
            "name": "Sicherung 10A",
            "manufacturer": "Wago",
            "description": "Test item",
            "category_id": meta["categories"][0]["id"],
            "item_type_id": meta["item_types"][0]["id"],
            "unit": "pcs",
            "minimum_stock": 2,
        },
    )
    assert response.status_code == 200, response.text
    return response.json()


def wait_for_snapshot_completion(admin_client, snapshot_id: str, timeout_seconds: float = 5.0):
    deadline = time.time() + timeout_seconds
    while time.time() < deadline:
        response = admin_client.get(f"/api/v1/admin/backups/{snapshot_id}")
        assert response.status_code == 200, response.text
        payload = response.json()
        if payload["status"] in {"SUCCESS", "FAILED"}:
            return payload
        time.sleep(0.05)
    raise AssertionError(f"Backup snapshot {snapshot_id} did not finish in time.")


def _mock_ai_count_provider(monkeypatch, result_count: int = 5, confidence: float = 0.88):
    from app.integrations.openai import OpenAIImageCounter

    monkeypatch.setattr(settings, "ai_count_provider", "openai")
    monkeypatch.setattr(settings, "openai_api_key", "test-openai-key")

    def fake_count_image(self, image_bytes: bytes, mime_type: str, *, item_name=None):
        return {
            "result_count": result_count,
            "confidence": confidence,
            "grouped_result_json": {"provider": "openai", "method": "whole_objects_v1", "mime_type": mime_type, "bytes": len(image_bytes)},
            "notes": "mocked",
            "raw_provider_response_json": {"mocked": True},
        }

    monkeypatch.setattr(OpenAIImageCounter, "count_image", fake_count_image)


def _build_test_count_ml_model(model_path: Path, predicted_count: int = 22):
    import numpy as np

    image_size = 4
    feature_len = image_size * image_size + 7
    artifact = {
        "model_type": "count_regressor_knn",
        "image_size": image_size,
        "k": 1,
        "x_train": np.zeros((1, feature_len), dtype=np.float32),
        "y_train": np.array([predicted_count], dtype=np.int32),
        "dataset_csv": "tests",
        "sample_count": 1,
        "unique_counts": [predicted_count],
        "paths": ["synthetic"],
        "model_version": "test-model-v1",
        "trained_at": "2026-04-10T12:00:00Z",
    }
    with model_path.open("wb") as file:
        pickle.dump(artifact, file)


def _build_synthetic_count_image_bytes():
    import cv2
    import numpy as np

    image = np.full((420, 420, 3), 255, dtype=np.uint8)
    centers = [(70, 70), (160, 70), (250, 70), (340, 70), (115, 170), (205, 170), (295, 170)]
    for center in centers:
        cv2.circle(image, center, 22, (40, 40, 40), thickness=-1)
    encoded, payload = cv2.imencode(".png", image)
    assert encoded
    return payload.tobytes(), len(centers)


def test_login_success(client):
    response = client.post("/api/v1/auth/login", json={"email": "admin@example.com", "password": "secret"})
    assert response.status_code == 200
    assert response.json()["user"]["email"] == "admin@example.com"


def test_login_fail(client):
    response = client.post("/api/v1/auth/login", json={"email": "admin@example.com", "password": "wrong"})
    assert response.status_code == 401


def test_admin_can_manage_local_users(admin_client, db_session):
    create_response = admin_client.post(
        "/api/v1/admin/users",
        json={
            "email": "reader@example.com",
            "password": "secret123",
            "role_name": "VIEWER",
            "must_change_password": True,
            "is_active": True,
        },
    )
    assert create_response.status_code == 200, create_response.text
    created = create_response.json()
    assert created["email"] == "reader@example.com"
    assert created["role_name"] == "VIEWER"
    assert created["must_change_password"] is True

    update_response = admin_client.patch(
        f"/api/v1/admin/users/{created['id']}",
        json={"email": "writer2@example.com", "role_name": "EDITOR"},
    )
    assert update_response.status_code == 200, update_response.text
    assert update_response.json()["email"] == "writer2@example.com"
    assert update_response.json()["role_name"] == "EDITOR"

    reset_response = admin_client.post(
        f"/api/v1/admin/users/{created['id']}/password",
        json={"new_password": "reset1234", "must_change_password": True},
    )
    assert reset_response.status_code == 200, reset_response.text
    assert reset_response.json()["must_change_password"] is True

    deactivate_response = admin_client.post(f"/api/v1/admin/users/{created['id']}/deactivate")
    assert deactivate_response.status_code == 200, deactivate_response.text
    assert deactivate_response.json()["is_active"] is False

    activate_response = admin_client.post(f"/api/v1/admin/users/{created['id']}/activate")
    assert activate_response.status_code == 200, activate_response.text
    assert activate_response.json()["is_active"] is True

    listed = admin_client.get("/api/v1/admin/users")
    assert listed.status_code == 200, listed.text
    assert any(entry["email"] == "writer2@example.com" for entry in listed.json())


def test_non_admin_cannot_access_admin_users(writer_client):
    response = writer_client.get("/api/v1/admin/users")
    assert response.status_code == 403


def test_non_admin_cannot_access_backup_restore_endpoints(writer_client):
    assert writer_client.get("/api/v1/admin/backups").status_code == 403
    assert writer_client.post("/api/v1/admin/backups").status_code == 403
    assert writer_client.post("/api/v1/admin/backups/any-snapshot/restore").status_code == 403


def test_admin_can_create_list_and_download_backup(admin_client):
    create_response = admin_client.post("/api/v1/admin/backups")
    assert create_response.status_code == 200, create_response.text
    snapshot = create_response.json()["snapshot"]
    assert snapshot["kind"] == "MANUAL"

    finished_snapshot = wait_for_snapshot_completion(admin_client, snapshot["id"])
    assert finished_snapshot["status"] == "SUCCESS", finished_snapshot
    assert finished_snapshot["file_path"]
    assert finished_snapshot["sha256"]
    backup_file = Path(settings.backup_dir) / finished_snapshot["file_path"]
    assert backup_file.exists()
    assert backup_file.stat().st_size > 0

    list_response = admin_client.get("/api/v1/admin/backups")
    assert list_response.status_code == 200, list_response.text
    assert any(entry["id"] == snapshot["id"] for entry in list_response.json())

    download_response = admin_client.get(f"/api/v1/admin/backups/{snapshot['id']}/download")
    assert download_response.status_code == 200, download_response.text
    assert len(download_response.content) > 0


def test_admin_cannot_start_online_restore(admin_client, monkeypatch):
    monkeypatch.setattr(settings, "environment", "production")
    response = admin_client.post("/api/v1/admin/backups/any-snapshot/restore")
    assert response.status_code == 409, response.text
    assert response.json()["error"]["code"] == "RESTORE_OFFLINE_REQUIRED"
    assert admin_client.get("/api/v1/admin/backups").json() == []


def test_parallel_backup_starts_are_blocked(admin_client, db_session):
    lock_row = db_session.get(BackupOperationLock, 1)
    if not lock_row:
        lock_row = BackupOperationLock(id=1, is_locked=True, operation="BACKUP", operation_id="manual-test", locked_at=datetime.now(UTC))
        db_session.add(lock_row)
    else:
        lock_row.is_locked = True
        lock_row.operation = "BACKUP"
        lock_row.operation_id = "manual-test"
        lock_row.locked_at = datetime.now(UTC)
    db_session.commit()

    blocked_response = admin_client.post("/api/v1/admin/backups")
    assert blocked_response.status_code == 409, blocked_response.text
    assert blocked_response.json()["error"]["code"] == "BACKUP_OPERATION_LOCKED"


def test_scheduled_backup_is_marked_as_scheduled(db_session, admin_client):
    scheduled_snapshot = BackupRestoreService(db_session).create_scheduled_backup_sync()
    assert scheduled_snapshot.kind == BackupSnapshotKind.SCHEDULED

    snapshots = admin_client.get("/api/v1/admin/backups").json()
    assert any(entry["id"] == str(scheduled_snapshot.id) and entry["kind"] == "SCHEDULED" for entry in snapshots)


def test_deactivated_user_cannot_login(client):
    assert client.post("/api/v1/auth/login", json={"email": "admin@example.com", "password": "secret"}).status_code == 200
    create_response = client.post(
        "/api/v1/admin/users",
        json={
            "email": "inactive@example.com",
            "password": "secret123",
            "role_name": "VIEWER",
            "must_change_password": True,
            "is_active": True,
        },
    )
    assert create_response.status_code == 200, create_response.text
    user_id = create_response.json()["id"]
    assert client.post(f"/api/v1/admin/users/{user_id}/deactivate").status_code == 200
    assert client.post("/api/v1/auth/logout").status_code == 200

    login_response = client.post("/api/v1/auth/login", json={"email": "inactive@example.com", "password": "secret123"})
    assert login_response.status_code == 401


def test_self_password_change_clears_must_change_password(client, db_session):
    read_role = db_session.scalar(select(Role).where(Role.name == "VIEWER"))
    user = User(
        email=normalize_email("mustchange@example.com"),
        password_hash=hash_password("secret123"),
        is_active=True,
        must_change_password=True,
    )
    db_session.add(user)
    db_session.flush()
    db_session.add(UserRole(user_id=user.id, role_id=read_role.id))
    db_session.commit()

    login_response = client.post("/api/v1/auth/login", json={"email": "mustchange@example.com", "password": "secret123"})
    assert login_response.status_code == 200, login_response.text
    assert login_response.json()["user"]["must_change_password"] is True

    change_response = client.post(
        "/api/v1/users/me/password",
        json={"current_password": "secret123", "new_password": "changed123"},
    )
    assert change_response.status_code == 200, change_response.text
    assert change_response.json()["must_change_password"] is False

    session_response = client.get("/api/v1/auth/session")
    assert session_response.status_code == 200
    assert session_response.json()["user"]["must_change_password"] is False


def test_last_active_admin_cannot_be_downgraded(admin_client):
    admin = next(entry for entry in admin_client.get("/api/v1/admin/users").json() if entry["email"] == "admin@example.com")
    downgrade_response = admin_client.patch(
        f"/api/v1/admin/users/{admin['id']}",
        json={"role_name": "EDITOR"},
    )
    assert downgrade_response.status_code == 400, downgrade_response.text
    assert downgrade_response.json()["error"]["code"] == "LAST_ACTIVE_ADMIN_REQUIRED"


def test_legacy_multi_role_user_uses_highest_effective_role_and_normalizes_on_save(admin_client, db_session):
    read_role = db_session.scalar(select(Role).where(Role.name == "VIEWER"))
    write_role = db_session.scalar(select(Role).where(Role.name == "EDITOR"))
    user = User(
        email=normalize_email("legacy@example.com"),
        password_hash=hash_password("secret123"),
        is_active=True,
    )
    db_session.add(user)
    db_session.flush()
    db_session.add_all(
        [
            UserRole(user_id=user.id, role_id=read_role.id),
            UserRole(user_id=user.id, role_id=write_role.id),
        ]
    )
    db_session.commit()

    detail_response = admin_client.get(f"/api/v1/admin/users/{user.id}")
    assert detail_response.status_code == 200, detail_response.text
    assert detail_response.json()["role_name"] == "EDITOR"

    patch_response = admin_client.patch(f"/api/v1/admin/users/{user.id}", json={"email": "legacy2@example.com"})
    assert patch_response.status_code == 200, patch_response.text

    db_session.refresh(user)
    assert len(user.user_roles) == 1
    assert user.roles[0].name == "EDITOR"


def test_user_settings_defaults(admin_client):
    response = admin_client.get("/api/v1/users/me/settings")
    assert response.status_code == 200
    assert response.json() == {"theme_mode": "SYSTEM", "theme_plate": "DEFAULT"}


def test_user_settings_update_persists(admin_client):
    response = admin_client.put("/api/v1/users/me/settings", json={"theme_mode": "DARK", "theme_plate": "GREEN"})
    assert response.status_code == 200
    assert response.json() == {"theme_mode": "DARK", "theme_plate": "GREEN"}

    follow_up = admin_client.get("/api/v1/users/me/settings")
    assert follow_up.status_code == 200
    assert follow_up.json() == {"theme_mode": "DARK", "theme_plate": "GREEN"}


def test_user_settings_reject_invalid_values(admin_client):
    response = admin_client.put("/api/v1/users/me/settings", json={"theme_mode": "NEON", "theme_plate": "DEFAULT"})
    assert response.status_code == 422


def test_user_settings_are_isolated_per_user(client):
    assert client.post("/api/v1/auth/login", json={"email": "admin@example.com", "password": "secret"}).status_code == 200
    assert client.put("/api/v1/users/me/settings", json={"theme_mode": "LIGHT", "theme_plate": "ORANGE"}).status_code == 200
    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.post("/api/v1/auth/login", json={"email": "writer@example.com", "password": "secret"}).status_code == 200

    writer_response = client.get("/api/v1/users/me/settings")
    assert writer_response.status_code == 200
    assert writer_response.json() == {"theme_mode": "SYSTEM", "theme_plate": "DEFAULT"}


def test_http_404_uses_api_error_format(client):
    response = client.get("/api/v1/does-not-exist")
    assert response.status_code == 404
    assert response.json() == {
        "error": {
            "code": "NOT_FOUND",
            "message": "Endpoint not found.",
            "details": "Not Found",
        }
    }


def test_item_create(writer_client):
    payload = create_item(writer_client)
    assert payload["name"] == "Sicherung 10A"
    meta = writer_client.get("/api/v1/meta")
    assert meta.status_code == 200
    assert [entry["canonical_value"] for entry in meta.json()["units"]] == ["pcs", "set"]


def test_item_image_upload_accepts_multiple_files_and_avif(writer_client):
    item = create_item(writer_client)
    response = writer_client.post(
        f"/api/v1/items/{item['id']}/images",
        files=[
            ("files", ("front.jpg", BytesIO(b"front-image"), "image/jpeg")),
            ("files", ("detail.avif", BytesIO(b"detail-image"), "image/avif")),
        ],
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert len(payload) == 2
    assert {entry["mime_type"] for entry in payload} == {"image/jpeg", "image/avif"}


def test_item_image_upload_rejects_files_larger_than_limit(writer_client):
    item = create_item(writer_client)
    response = writer_client.post(
        f"/api/v1/items/{item['id']}/images",
        files=[
            (
                "files",
                ("oversized.png", BytesIO(b"x" * (settings.max_upload_size_mb * 1024 * 1024 + 1)), "image/png"),
            )
        ],
    )
    assert response.status_code == 413, response.text
    assert response.json()["error"]["code"] == "FILE_TOO_LARGE"


def test_item_image_upload_rejects_more_than_ten_images_per_item(writer_client):
    item = create_item(writer_client)
    response = writer_client.post(
        f"/api/v1/items/{item['id']}/images",
        files=[
            ("files", (f"image-{index}.png", BytesIO(b"ok"), "image/png"))
            for index in range(settings.max_item_images_per_item + 1)
        ],
    )
    assert response.status_code == 400, response.text
    assert response.json()["error"]["code"] == "ITEM_IMAGE_LIMIT_EXCEEDED"

    detail = writer_client.get(f"/api/v1/items/{item['id']}")
    assert detail.status_code == 200
    assert detail.json()["images"] == []


def test_item_history_lists_movements_images_and_reservations(writer_client):
    item = create_item(writer_client)
    image_upload = writer_client.post(
        f"/api/v1/items/{item['id']}/images",
        files=[("files", ("front.jpg", BytesIO(b"front-image"), "image/jpeg"))],
    )
    assert image_upload.status_code == 200, image_upload.text

    movement = writer_client.post(
        f"/api/v1/items/{item['id']}/movements",
        json={"quantity": 3, "movement_type": "IN", "reason": "MANUAL"},
    )
    assert movement.status_code == 200, movement.text

    reservation = writer_client.post(
        f"/api/v1/items/{item['id']}/reservations",
        json={"quantity": 1, "target_label": "Projekt A"},
    )
    assert reservation.status_code == 200, reservation.text

    history_response = writer_client.get(f"/api/v1/items/{item['id']}/history")
    assert history_response.status_code == 200, history_response.text
    history = history_response.json()
    entry_types = {entry["entry_type"] for entry in history}
    assert "ITEM_CREATED" in entry_types
    assert "IMAGE_ADDED" in entry_types
    assert "STOCK_IN" in entry_types
    assert "RESERVATION_CREATED" in entry_types
    timestamps = [datetime.fromisoformat(entry["occurred_at"].replace("Z", "+00:00")) for entry in history]
    assert timestamps == sorted(timestamps, reverse=True)


def test_item_history_item_update_only_lists_changed_fields(writer_client):
    item = create_item(writer_client)
    response = writer_client.patch(
        f"/api/v1/items/{item['id']}",
        json={"manufacturer": "Phoenix Contact"},
    )
    assert response.status_code == 200, response.text

    history_response = writer_client.get(f"/api/v1/items/{item['id']}/history")
    assert history_response.status_code == 200, history_response.text
    history = history_response.json()
    update_entry = next(entry for entry in history if entry["entry_type"] == "ITEM_UPDATED")
    assert update_entry["changes"] == [
        {
            "field": "manufacturer",
            "label": "Hersteller",
            "before": "Wago",
            "after": "Phoenix Contact",
        }
    ]


def test_item_history_contains_reservation_status_changes(writer_client):
    item = create_item(writer_client)
    movement_response = writer_client.post(
        f"/api/v1/items/{item['id']}/movements",
        json={"quantity": 2, "movement_type": "IN", "reason": "MANUAL"},
    )
    assert movement_response.status_code == 200, movement_response.text
    reservation_response = writer_client.post(
        f"/api/v1/items/{item['id']}/reservations",
        json={"quantity": 1, "target_label": "Projekt B"},
    )
    assert reservation_response.status_code == 200, reservation_response.text
    reservation = reservation_response.json()

    release_response = writer_client.post(f"/api/v1/reservations/{reservation['id']}/release")
    assert release_response.status_code == 200, release_response.text

    history_response = writer_client.get(f"/api/v1/items/{item['id']}/history")
    assert history_response.status_code == 200, history_response.text
    history = history_response.json()
    assert any(entry["entry_type"] == "RESERVATION_RELEASED" for entry in history)


def test_item_ai_count_apply_creates_correction_and_history(writer_client, monkeypatch):
    _mock_ai_count_provider(monkeypatch, result_count=8, confidence=0.93)
    item = create_item(writer_client)

    initial_movement = writer_client.post(
        f"/api/v1/items/{item['id']}/movements",
        json={"quantity": 3, "movement_type": "IN", "reason": "MANUAL"},
    )
    assert initial_movement.status_code == 200, initial_movement.text

    run_response = writer_client.post(
        f"/api/v1/items/{item['id']}/ai-count",
        files=[("file", ("count.jpg", BytesIO(b"fake-image"), "image/jpeg"))],
    )
    assert run_response.status_code == 200, run_response.text
    run = run_response.json()
    assert run["status"] == "COMPLETED"
    assert run["result_count"] == 8
    assert run["can_apply"] is True
    incorrect = writer_client.post(f"/api/v1/items/{item['id']}/ai-count-runs/{run['id']}/apply", json={"checked_count": 4})
    assert incorrect.status_code == 409
    assert incorrect.json()["error"]["code"] == "AI_COUNT_CONFIRMATION_MISMATCH"
    assert writer_client.get(f"/api/v1/items/{item['id']}").json()["current_stock"] == 3

    apply_response = writer_client.post(f"/api/v1/items/{item['id']}/ai-count-runs/{run['id']}/apply", json={"checked_count": 8})
    assert apply_response.status_code == 200, apply_response.text
    apply_payload = apply_response.json()
    assert apply_payload["target_stock"] == 8.0
    assert apply_payload["previous_stock"] == 3.0
    assert apply_payload["delta"] == 5.0
    assert apply_payload["applied"] is True
    assert apply_payload["movement_id"] is not None

    detail = writer_client.get(f"/api/v1/items/{item['id']}")
    assert detail.status_code == 200
    assert detail.json()["current_stock"] == 8.0

    history = writer_client.get(f"/api/v1/items/{item['id']}/history").json()
    assert any(entry["entry_type"] == "AI_COUNT_APPLIED" for entry in history)


def test_item_ai_count_apply_returns_no_change_if_stock_already_matches(writer_client, monkeypatch):
    _mock_ai_count_provider(monkeypatch, result_count=4, confidence=0.9)
    item = create_item(writer_client)
    writer_client.post(
        f"/api/v1/items/{item['id']}/movements",
        json={"quantity": 4, "movement_type": "IN", "reason": "MANUAL"},
    )

    run_response = writer_client.post(
        f"/api/v1/items/{item['id']}/ai-count",
        files=[("file", ("count.jpg", BytesIO(b"fake-image"), "image/jpeg"))],
    )
    run_id = run_response.json()["id"]

    apply_response = writer_client.post(f"/api/v1/items/{item['id']}/ai-count-runs/{run_id}/apply", json={"checked_count": 4})
    assert apply_response.status_code == 200, apply_response.text
    payload = apply_response.json()
    assert payload["applied"] is False
    assert payload["delta"] == 0.0
    assert payload["movement_id"] is None


def test_item_ai_count_apply_rejects_wrong_item_run_pair(writer_client, monkeypatch):
    _mock_ai_count_provider(monkeypatch, result_count=2, confidence=0.84)
    item_one = create_item(writer_client)
    item_two = create_item(writer_client)

    run_response = writer_client.post(
        f"/api/v1/items/{item_one['id']}/ai-count",
        files=[("file", ("count.jpg", BytesIO(b"fake-image"), "image/jpeg"))],
    )
    run_id = run_response.json()["id"]

    apply_response = writer_client.post(f"/api/v1/items/{item_two['id']}/ai-count-runs/{run_id}/apply", json={"checked_count": 5})
    assert apply_response.status_code == 400, apply_response.text
    assert apply_response.json()["error"]["code"] == "AI_COUNT_RUN_ITEM_MISMATCH"


def test_item_ai_count_accepts_provider_override(writer_client, monkeypatch, tmp_path):
    model_path = tmp_path / "count-regressor.user22.pkl"
    _build_test_count_ml_model(model_path, predicted_count=22)
    monkeypatch.setattr(settings, "count_ml_model_path", str(model_path))
    monkeypatch.setattr(settings, "ai_count_provider", "openai")

    item = create_item(writer_client)
    image_bytes, _ = _build_synthetic_count_image_bytes()
    run_response = writer_client.post(
        f"/api/v1/items/{item['id']}/ai-count?provider=count_ml",
        files=[("file", ("count.jpg", BytesIO(image_bytes), "image/jpeg"))],
    )
    assert run_response.status_code == 200, run_response.text
    payload = run_response.json()
    assert payload["provider"] == "count_ml"
    assert payload["result_count"] == 22


def test_item_image_order_can_be_reordered(writer_client):
    item = create_item(writer_client)
    upload = writer_client.post(
        f"/api/v1/items/{item['id']}/images",
        files=[
            ("files", ("front.jpg", BytesIO(b"front-image"), "image/jpeg")),
            ("files", ("detail.png", BytesIO(b"detail-image"), "image/png")),
        ],
    )
    assert upload.status_code == 200, upload.text
    images = upload.json()
    reordered = writer_client.patch(
        f"/api/v1/items/{item['id']}/images/order",
        json={"image_ids": [images[1]["id"], images[0]["id"]]},
    )
    assert reordered.status_code == 200, reordered.text
    assert [entry["id"] for entry in reordered.json()] == [images[1]["id"], images[0]["id"]]
    detail = writer_client.get(f"/api/v1/items/{item['id']}")
    assert detail.status_code == 200
    assert [entry["id"] for entry in detail.json()["images"]] == [images[1]["id"], images[0]["id"]]


def test_item_create_rejects_unknown_unit(writer_client):
    meta = writer_client.get("/api/v1/meta").json()
    response = writer_client.post(
        "/api/v1/items",
        json={
            "name": "Sicherung 10A",
            "manufacturer": "Wago",
            "description": "Test item",
            "category_id": meta["categories"][0]["id"],
            "item_type_id": meta["item_types"][0]["id"],
            "unit": "invalid",
            "minimum_stock": 2,
        },
    )
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "UNIT_INVALID"


def test_bulk_update_items(writer_client):
    item_one = create_item(writer_client)
    item_two = create_item(writer_client)
    meta = writer_client.get("/api/v1/meta").json()
    response = writer_client.post(
        "/api/v1/items/bulk/update",
        json={
            "item_ids": [item_one["id"], item_two["id"]],
            "manufacturer": "Bulk Labs",
            "item_type_id": meta["item_types"][0]["id"],
        },
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert len(payload) == 2
    assert {entry["manufacturer"] for entry in payload} == {"Bulk Labs"}


def test_bulk_delete_items(admin_client):
    item_one = create_item(admin_client)
    item_two = create_item(admin_client)
    response = admin_client.post("/api/v1/items/bulk/delete", json={"item_ids": [item_one["id"], item_two["id"]]})
    assert response.status_code == 200, response.text
    assert response.json()["count"] == 2
    follow_up = admin_client.get("/api/v1/items")
    ids = {entry["id"] for entry in follow_up.json()}
    assert item_one["id"] not in ids
    assert item_two["id"] not in ids


def test_stock_in_and_out(writer_client):
    item = create_item(writer_client)
    response = writer_client.post(
        f"/api/v1/items/{item['id']}/movements",
        json={"quantity": 10, "movement_type": "IN", "reason": "DELIVERY"},
    )
    assert response.status_code == 200
    detail = writer_client.get(f"/api/v1/items/{item['id']}")
    assert detail.json()["current_stock"] == 10.0

    response = writer_client.post(
        f"/api/v1/items/{item['id']}/movements",
        json={"quantity": 4, "movement_type": "OUT", "reason": "USAGE"},
    )
    assert response.status_code == 200
    detail = writer_client.get(f"/api/v1/items/{item['id']}")
    assert detail.json()["current_stock"] == 6.0


def test_stock_out_fail_when_insufficient(writer_client):
    item = create_item(writer_client)
    response = writer_client.post(
        f"/api/v1/items/{item['id']}/movements",
        json={"quantity": 1, "movement_type": "OUT", "reason": "USAGE"},
    )
    assert response.status_code == 409


def test_manufacturer_suggestions(writer_client):
    create_item(writer_client)
    response = writer_client.get("/api/v1/suggestions/manufacturers", params={"q": "Wa"})
    assert response.status_code == 200
    assert {entry["value"] for entry in response.json()} == {"Waveshare", "Wago"}


def test_create_item_adds_unknown_manufacturer_to_catalog(writer_client):
    meta = writer_client.get("/api/v1/meta").json()
    response = writer_client.post(
        "/api/v1/items",
        json={
            "name": "ESP32 Board",
            "manufacturer": "Espressif",
            "description": "Dev board",
            "category_id": meta["categories"][0]["id"],
            "item_type_id": meta["item_types"][0]["id"],
            "unit": "pcs",
            "minimum_stock": 1,
        },
    )
    assert response.status_code == 200, response.text

    suggestions = writer_client.get("/api/v1/suggestions/manufacturers", params={"q": "Esp"})
    assert suggestions.status_code == 200
    assert [entry["value"] for entry in suggestions.json()] == ["Espressif"]


def test_reservation_and_available_stock(writer_client):
    item = create_item(writer_client)
    writer_client.post(f"/api/v1/items/{item['id']}/movements", json={"quantity": 5, "movement_type": "IN", "reason": "DELIVERY"})
    response = writer_client.post(
        f"/api/v1/items/{item['id']}/reservations",
        json={"quantity": 2, "target_label": "Projekt Alpha"},
    )
    assert response.status_code == 200
    detail = writer_client.get(f"/api/v1/items/{item['id']}")
    assert detail.json()["reserved_stock"] == 2.0
    assert detail.json()["available_stock"] == 3.0


def test_reservation_target_suggestions_use_active_reservations(writer_client):
    item_one = create_item(writer_client)
    item_two = create_item(writer_client)
    writer_client.post(f"/api/v1/items/{item_one['id']}/movements", json={"quantity": 5, "movement_type": "IN", "reason": "DELIVERY"})
    writer_client.post(f"/api/v1/items/{item_two['id']}/movements", json={"quantity": 5, "movement_type": "IN", "reason": "DELIVERY"})
    created = writer_client.post(
        f"/api/v1/items/{item_one['id']}/reservations",
        json={"quantity": 2, "target_label": "Projekt Alpha"},
    )
    assert created.status_code == 200
    response = writer_client.get("/api/v1/suggestions/reservation-targets", params={"q": "Pro"})
    assert response.status_code == 200
    assert response.json() == [{"value": "Projekt Alpha"}]
    reservation_id = created.json()["id"]
    assert writer_client.post(f"/api/v1/reservations/{reservation_id}/release").status_code == 200
    follow_up = writer_client.get("/api/v1/suggestions/reservation-targets", params={"q": "Pro"})
    assert follow_up.status_code == 200
    assert follow_up.json() == []


def test_reservation_blocked_when_not_enough_available(writer_client):
    item = create_item(writer_client)
    writer_client.post(f"/api/v1/items/{item['id']}/movements", json={"quantity": 1, "movement_type": "IN", "reason": "DELIVERY"})
    response = writer_client.post(
        f"/api/v1/items/{item['id']}/reservations",
        json={"quantity": 3, "target_label": "Projekt Beta"},
    )
    assert response.status_code == 409


def test_inventory_finalize_creates_correction(writer_client):
    item = create_item(writer_client)
    writer_client.post(f"/api/v1/items/{item['id']}/movements", json={"quantity": 5, "movement_type": "IN", "reason": "DELIVERY"})
    session = writer_client.post("/api/v1/inventory/sessions", json={"name": "April"}).json()
    session = writer_client.post(f"/api/v1/inventory/sessions/{session['id']}/rows", json=[{"item_id": item["id"]}]).json()
    row_id = session["rows"][0]["id"]
    writer_client.patch(f"/api/v1/inventory/rows/{row_id}", json={"counted_stock": 7})
    finalize = writer_client.post(f"/api/v1/inventory/sessions/{session['id']}/finalize")
    assert finalize.status_code == 200
    detail = writer_client.get(f"/api/v1/items/{item['id']}")
    assert detail.json()["current_stock"] == 7.0


def test_finalize_retry_returns_original_result(writer_client):
    item = create_item(writer_client)
    session = writer_client.post("/api/v1/inventory/sessions", json={"name": "Mai"}).json()
    writer_client.post(f"/api/v1/inventory/sessions/{session['id']}/rows", json=[{"item_id": item["id"]}])
    first = writer_client.post(f"/api/v1/inventory/sessions/{session['id']}/finalize")
    retry = writer_client.post(f"/api/v1/inventory/sessions/{session['id']}/finalize")
    assert first.status_code == retry.status_code == 200
    assert first.json() == retry.json()


def test_inventory_row_ai_count_apply_sets_counted_stock(writer_client, monkeypatch):
    _mock_ai_count_provider(monkeypatch, result_count=7, confidence=0.95)
    item = create_item(writer_client)
    writer_client.post(f"/api/v1/items/{item['id']}/movements", json={"quantity": 5, "movement_type": "IN", "reason": "MANUAL"})
    session = writer_client.post("/api/v1/inventory/sessions", json={"name": "AI Count Session"}).json()
    session = writer_client.post(f"/api/v1/inventory/sessions/{session['id']}/rows", json=[{"item_id": item["id"]}]).json()
    row = session["rows"][0]

    run_response = writer_client.post(
        f"/api/v1/inventory/rows/{row['id']}/ai-count",
        files=[("file", ("row.jpg", BytesIO(b"row-image"), "image/jpeg"))],
    )
    assert run_response.status_code == 200, run_response.text
    run_id = run_response.json()["id"]

    apply_response = writer_client.post(f"/api/v1/inventory/rows/{row['id']}/ai-count-runs/{run_id}/apply", json={"checked_count": 7})
    assert apply_response.status_code == 200, apply_response.text
    payload = apply_response.json()
    assert payload["status"] == "COUNTED"
    assert payload["counted_stock"] == 7.0
    assert payload["delta"] == 2.0


def test_non_editor_cannot_count_or_apply_ai_runs(client, monkeypatch):
    _mock_ai_count_provider(monkeypatch, result_count=3, confidence=0.91)
    assert client.post("/api/v1/auth/login", json={"email": "writer@example.com", "password": "secret"}).status_code == 200
    item = create_item(client)
    run_response = client.post(
        f"/api/v1/items/{item['id']}/ai-count",
        files=[("file", ("count.jpg", BytesIO(b"fake-image"), "image/jpeg"))],
    )
    assert run_response.status_code == 200, run_response.text
    run_id = run_response.json()["id"]
    assert client.post("/api/v1/auth/logout").status_code == 200
    assert client.post("/api/v1/auth/login", json={"email": "viewer@example.com", "password": "secret"}).status_code == 200

    count_response = client.post(
        f"/api/v1/items/{item['id']}/ai-count",
        files=[("file", ("count.jpg", BytesIO(b"fake-image"), "image/jpeg"))],
    )
    assert count_response.status_code == 403

    apply_response = client.post(f"/api/v1/items/{item['id']}/ai-count-runs/{run_id}/apply", json={"checked_count": 3})
    assert apply_response.status_code == 403


def test_ai_count_returns_clear_quota_error_message(writer_client, monkeypatch):
    from app.integrations.openai import OpenAIImageCounter

    monkeypatch.setattr(settings, "ai_count_provider", "openai")
    monkeypatch.setattr(settings, "openai_api_key", "test-openai-key")

    def fake_count_image(self, image_bytes: bytes, mime_type: str, *, item_name=None):
        raise RuntimeError("insufficient_quota")

    monkeypatch.setattr(OpenAIImageCounter, "count_image", fake_count_image)
    item = create_item(writer_client)

    response = writer_client.post(
        f"/api/v1/items/{item['id']}/ai-count",
        files=[("file", ("count.jpg", BytesIO(b"fake-image"), "image/jpeg"))],
    )
    assert response.status_code == 402, response.text
    payload = response.json()["error"]
    assert payload["code"] == "AI_QUOTA_EXCEEDED"
    assert "Kontingent" in payload["message"]


def test_attribute_resolution_and_missing_required_warning(writer_client):
    item = create_item(writer_client)
    detail = writer_client.get(f"/api/v1/items/{item['id']}").json()
    assert "voltage" in detail["missing_required_attributes"]


def test_catalog_suggestion_hit(admin_client):
    catalog = admin_client.post("/api/v1/admin/catalogs", json={"key": "materials", "label": "Materials"}).json()
    admin_client.post(f"/api/v1/admin/catalogs/{catalog['id']}/values", json={"canonical_value": "Steel"})
    response = admin_client.get("/api/v1/suggestions/catalogs/materials", params={"q": "St"})
    assert response.status_code == 200
    assert response.json()[0]["value"] == "Steel"


def test_create_item_can_set_initial_stock_and_storage(admin_client):
    meta = admin_client.get("/api/v1/meta").json()
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Initial Lager", "code": "INI"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={"location_id": location["id"], "code": "AA", "label": "Initial-AA"},
    ).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "01"}).json()
    bin_entry = admin_client.post("/api/v1/admin/storage/bins", json={"drawer_id": drawer["id"], "code": "1"}).json()

    item = admin_client.post(
        "/api/v1/items",
        json={
            "name": "Initial Item",
            "manufacturer": "Maker",
            "category_id": meta["categories"][0]["id"],
            "item_type_id": meta["item_types"][0]["id"],
            "unit": "pcs",
            "initial_stock": 12,
            "location_id": location["id"],
            "shelf_id": shelf["id"],
            "drawer_id": drawer["id"],
            "bin_id": bin_entry["id"],
        },
    )
    assert item.status_code == 200, item.text
    payload = item.json()
    assert payload["current_stock"] == 12
    assert payload["storage"]["bin"]["code"] == "1"


def test_admin_catalog_list_includes_created_values(admin_client):
    catalog = admin_client.post("/api/v1/admin/catalogs", json={"key": "finishes", "label": "Finishes"}).json()
    add_response = admin_client.post(f"/api/v1/admin/catalogs/{catalog['id']}/values", json={"canonical_value": "Matte"})
    assert add_response.status_code == 200

    catalogs = admin_client.get("/api/v1/admin/catalogs")
    assert catalogs.status_code == 200
    finishes = next(entry for entry in catalogs.json() if entry["key"] == "finishes")
    assert [value["value"] for value in finishes["values"]] == ["Matte"]


def test_admin_category_and_item_type_crud(admin_client):
    categories = admin_client.get("/api/v1/admin/categories")
    assert categories.status_code == 200
    created_category = admin_client.post("/api/v1/admin/categories", json={"name": "Mechanik", "icon_name": "wrench"}).json()
    patched_category = admin_client.patch(f"/api/v1/admin/categories/{created_category['id']}", json={"icon_name": "hammer"})
    assert patched_category.status_code == 200
    assert patched_category.json()["icon_name"] == "hammer"

    item_types = admin_client.get("/api/v1/admin/item-types")
    assert item_types.status_code == 200
    created_type = admin_client.post("/api/v1/admin/item-types", json={"name": "Schraube", "icon_name": "bolt"}).json()
    patched_type = admin_client.patch(f"/api/v1/admin/item-types/{created_type['id']}", json={"name": "Schrauben"})
    assert patched_type.status_code == 200
    assert patched_type.json()["name"] == "Schrauben"


def test_storage_admin_create_and_item_context_attribute_definition(admin_client):
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Werkstatt", "code": "WS"}).json()
    shelf = admin_client.post("/api/v1/admin/storage/shelves", json={"location_id": location["id"], "code": "A1"}).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "D1"}).json()
    bin_entry = admin_client.post("/api/v1/admin/storage/bins", json={"drawer_id": drawer["id"], "code": "1"}).json()
    assert bin_entry["code"] == "1"

    item = create_item(admin_client)
    attribute_sets = admin_client.get("/api/v1/attribute-sets").json()
    new_attribute = admin_client.post(
        f"/api/v1/items/{item['id']}/attributes/definitions",
        json={
            "attribute_set_id": attribute_sets[0]["id"],
            "key": "ampere_rating",
            "label": "Ampere Rating",
            "data_type": "NUMBER",
            "required": False,
            "position": 3,
        },
    )
    assert new_attribute.status_code == 200
    patched_attribute = admin_client.patch(f"/api/v1/attributes/{new_attribute.json()['id']}", json={"label": "Ampere"})
    assert patched_attribute.status_code == 200
    assert patched_attribute.json()["label"] == "Ampere"


def test_storage_admin_overview_and_updates(admin_client):
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Hauptlager", "code": "HL"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={"location_id": location["id"], "code": "AA", "label": "Kleinteilemagazin-AA"},
    ).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "01"}).json()
    bin_entry = admin_client.post("/api/v1/admin/storage/bins", json={"drawer_id": drawer["id"], "code": "1"}).json()

    overview = admin_client.get("/api/v1/admin/storage/overview")
    assert overview.status_code == 200
    assert overview.json()["locations"][0]["shelves"][0]["drawers"][0]["bins"][0]["code"] == "1"

    updated_location = admin_client.patch(f"/api/v1/admin/storage/locations/{location['id']}", json={"name": "Nebenlager", "code": "NL"})
    updated_shelf = admin_client.patch(f"/api/v1/admin/storage/shelves/{shelf['id']}", json={"code": "AB", "label": "Kleinteilemagazin-AB"})
    updated_drawer = admin_client.patch(f"/api/v1/admin/storage/drawers/{drawer['id']}", json={"code": "02"})
    updated_bin = admin_client.patch(f"/api/v1/admin/storage/bins/{bin_entry['id']}", json={"code": "2"})

    assert updated_location.status_code == 200
    assert updated_location.json()["name"] == "Nebenlager"
    assert updated_shelf.status_code == 200
    assert updated_shelf.json()["code"] == "AB"
    assert updated_shelf.json()["label"] == "Kleinteilemagazin-AB"
    assert updated_drawer.status_code == 200
    assert updated_drawer.json()["code"] == "02"
    assert updated_bin.status_code == 200
    assert updated_bin.json()["code"] == "2"


def test_shelf_layout_and_partial_drawer_occupancy(admin_client):
    meta = admin_client.get("/api/v1/meta").json()
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Layout Lager", "code": "LAY"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={
            "location_id": location["id"],
            "code": "AA",
            "label": "Kleinteilemagazin-AA",
        },
    ).json()
    updated_shelf = admin_client.patch(
        f"/api/v1/admin/storage/shelves/{shelf['id']}",
        json={
            "code": "AA",
            "label": "Kleinteilemagazin-AA",
            "layout_blocks": [
                {"rows": 5, "columns": 6, "position": 0},
                {"rows": 2, "columns": 3, "position": 1},
            ],
        },
    )
    assert updated_shelf.status_code == 200, updated_shelf.text
    assert updated_shelf.json()["layout_blocks"] == [
        {"rows": 5, "columns": 6, "position": 0},
        {"rows": 2, "columns": 3, "position": 1},
    ]

    shelf_payload = admin_client.get(f"/api/v1/storage/shelves/{shelf['id']}").json()
    drawer = shelf_payload["drawers"][0]
    adjusted = admin_client.post(f"/api/v1/admin/storage/drawers/{drawer['id']}/bins/adjust", json={"target_count": 3})
    assert adjusted.status_code == 200

    overview = admin_client.get("/api/v1/admin/storage/overview").json()
    drawer_bins = overview["locations"][0]["shelves"][0]["drawers"][0]["bins"]
    first_bin_id = drawer_bins[0]["id"]
    second_bin_id = drawer_bins[1]["id"]

    for name, bin_id in [("Layout Item 1", first_bin_id), ("Layout Item 2", second_bin_id)]:
        created = admin_client.post(
            "/api/v1/items",
            json={
                "name": name,
                "manufacturer": "Layout Labs",
                "category_id": meta["categories"][0]["id"],
                "item_type_id": meta["item_types"][0]["id"],
                "unit": "pcs",
                "location_id": location["id"],
                "shelf_id": shelf["id"],
                "drawer_id": drawer["id"],
                "bin_id": bin_id,
            },
        )
        assert created.status_code == 200, created.text

    shelf_detail = admin_client.get(f"/api/v1/storage/shelves/{shelf['id']}")
    assert shelf_detail.status_code == 200, shelf_detail.text
    payload = shelf_detail.json()
    assert payload["layout_blocks"] == [
        {"rows": 5, "columns": 6, "position": 0},
        {"rows": 2, "columns": 3, "position": 1},
    ]
    assert payload["drawers"][0]["occupancy_state"] == "PARTIAL"
    assert payload["drawers"][0]["occupied_bin_count"] == 2
    assert payload["drawers"][0]["bin_count"] == 3
    assert payload["items"][0]["storage_path"].startswith("LAY / AA / 01 / ")


def test_shelf_layout_auto_generates_drawers(admin_client):
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Auto Layout", "code": "AUT"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={
            "location_id": location["id"],
            "code": "AA",
            "label": "Kleinteilemagazin-AA",
            "layout_blocks": [{"rows": 5, "columns": 6, "position": 0}],
        },
    )
    assert shelf.status_code == 200, shelf.text

    overview = admin_client.get("/api/v1/admin/storage/overview")
    assert overview.status_code == 200, overview.text
    drawers = overview.json()["locations"][0]["shelves"][0]["drawers"]
    assert len(drawers) == 30
    assert drawers[0]["code"] == "01"
    assert drawers[-1]["code"] == "30"

    updated = admin_client.patch(
        f"/api/v1/admin/storage/shelves/{shelf.json()['id']}",
        json={
            "code": "AA",
            "label": "Kleinteilemagazin-AA",
            "layout_blocks": [
                {"rows": 2, "columns": 3, "position": 0},
                {"rows": 5, "columns": 6, "position": 1},
            ],
        },
    )
    assert updated.status_code == 200, updated.text

    follow_up = admin_client.get(f"/api/v1/storage/shelves/{shelf.json()['id']}")
    assert follow_up.status_code == 200, follow_up.text
    payload = follow_up.json()
    assert payload["layout_blocks"] == [
        {"rows": 2, "columns": 3, "position": 0},
        {"rows": 5, "columns": 6, "position": 1},
    ]
    assert payload["drawers"][0]["code"] == "01"
    assert payload["drawers"][1]["code"] == "02"

    shrunk = admin_client.patch(
        f"/api/v1/admin/storage/shelves/{shelf.json()['id']}",
        json={
            "code": "AA",
            "label": "Kleinteilemagazin-AA",
            "layout_blocks": [{"rows": 2, "columns": 3, "position": 0}],
        },
    )
    assert shrunk.status_code == 200, shrunk.text

    shrunk_payload = admin_client.get(f"/api/v1/storage/shelves/{shelf.json()['id']}").json()
    assert len(shrunk_payload["drawers"]) == 6
    assert [entry["code"] for entry in shrunk_payload["drawers"]] == ["01", "02", "03", "04", "05", "06"]

    cleared = admin_client.patch(
        f"/api/v1/admin/storage/shelves/{shelf.json()['id']}",
        json={
            "code": "AA",
            "label": "Kleinteilemagazin-AA",
            "layout_blocks": [],
        },
    )
    assert cleared.status_code == 200, cleared.text

    cleared_payload = admin_client.get(f"/api/v1/storage/shelves/{shelf.json()['id']}").json()
    assert cleared_payload["layout_blocks"] == []
    assert cleared_payload["drawers"] == []


def test_location_detail_returns_shelves_drawers_and_items(admin_client):
    meta = admin_client.get("/api/v1/meta").json()
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Location Detail", "code": "LOC"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={
            "location_id": location["id"],
            "code": "AA",
            "label": "Kleinteilemagazin-AA",
            "layout_blocks": [{"rows": 2, "columns": 2, "position": 0}],
        },
    ).json()

    overview = admin_client.get("/api/v1/admin/storage/overview").json()
    drawer = overview["locations"][0]["shelves"][0]["drawers"][0]
    increased = admin_client.post(f"/api/v1/admin/storage/drawers/{drawer['id']}/bins/adjust", json={"target_count": 3})
    assert increased.status_code == 200, increased.text

    overview = admin_client.get("/api/v1/admin/storage/overview").json()
    drawer = overview["locations"][0]["shelves"][0]["drawers"][0]
    drawer_bins = drawer["bins"]

    item = admin_client.post(
        "/api/v1/items",
        json={
            "name": "Location Item",
            "manufacturer": "QA Labs",
            "category_id": meta["categories"][0]["id"],
            "item_type_id": meta["item_types"][0]["id"],
            "unit": "pcs",
            "location_id": location["id"],
            "shelf_id": shelf["id"],
            "drawer_id": drawer["id"],
            "bin_id": drawer_bins[1]["id"],
        },
    )
    assert item.status_code == 200, item.text

    response = admin_client.get(f"/api/v1/storage/locations/{location['id']}")
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["id"] == location["id"]
    assert payload["code"] == "LOC"
    assert payload["shelves"][0]["code"] == "AA"
    assert payload["shelves"][0]["layout_blocks"] == [{"rows": 2, "columns": 2, "position": 0}]
    assert payload["shelves"][0]["drawers"][0]["code"] == "01"
    assert payload["shelves"][0]["drawers"][0]["occupancy_state"] == "PARTIAL"
    assert payload["shelves"][0]["drawers"][0]["occupied_bin_count"] == 1
    assert payload["shelves"][0]["drawers"][0]["bin_count"] == 3
    assert [bin_entry["code"] for bin_entry in payload["shelves"][0]["drawers"][0]["bins"]] == ["1", "2", "3"]
    assert payload["items"][0]["item_name"] == "Location Item"
    assert payload["items"][0]["storage_path"] == "LOC / AA / 01 / 2"


def test_storage_bin_count_adjustment(admin_client):
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Bin Lager", "code": "BL"}).json()
    shelf = admin_client.post("/api/v1/admin/storage/shelves", json={"location_id": location["id"], "code": "S1"}).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "D1"}).json()

    increased = admin_client.post(f"/api/v1/admin/storage/drawers/{drawer['id']}/bins/adjust", json={"target_count": 3})
    assert increased.status_code == 200
    assert increased.json()["count"] == 3

    overview = admin_client.get("/api/v1/admin/storage/overview")
    drawer_bins = overview.json()["locations"][0]["shelves"][0]["drawers"][0]["bins"]
    assert [bin_entry["code"] for bin_entry in drawer_bins] == ["1", "2", "3"]


def test_first_drawer_bins_claim_existing_unbinned_items(admin_client):
    meta = admin_client.get("/api/v1/meta").json()
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Bin Claim Lager", "code": "BCL"}).json()
    shelf = admin_client.post("/api/v1/admin/storage/shelves", json={"location_id": location["id"], "code": "AA", "label": "Bin-Claim-AA"}).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "01"}).json()
    item = admin_client.post(
        "/api/v1/items",
        json={
            "name": "Unbinned Drawer Item",
            "manufacturer": "QA Labs",
            "category_id": meta["categories"][0]["id"],
            "item_type_id": meta["item_types"][0]["id"],
            "unit": "pcs",
            "location_id": location["id"],
            "shelf_id": shelf["id"],
            "drawer_id": drawer["id"],
        },
    )
    assert item.status_code == 200, item.text

    increased = admin_client.post(f"/api/v1/admin/storage/drawers/{drawer['id']}/bins/adjust", json={"target_count": 2})
    assert increased.status_code == 200, increased.text

    detail = admin_client.get(f"/api/v1/items/{item.json()['id']}")
    assert detail.status_code == 200
    payload = detail.json()
    assert payload["status"] == "STORED"
    assert payload["storage"]["drawer"]["id"] == drawer["id"]
    assert payload["storage"]["bin"]["code"] == "1"


def test_drawer_detail_returns_bins_and_item_storage_ids(admin_client):
    meta = admin_client.get("/api/v1/meta").json()
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Drawer Detail Lager", "code": "DDL"}).json()
    shelf = admin_client.post("/api/v1/admin/storage/shelves", json={"location_id": location["id"], "code": "AA", "label": "Drawer-Detail-AA"}).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "01"}).json()
    increased = admin_client.post(f"/api/v1/admin/storage/drawers/{drawer['id']}/bins/adjust", json={"target_count": 2})
    assert increased.status_code == 200, increased.text

    overview = admin_client.get("/api/v1/admin/storage/overview").json()
    drawer_bins = overview["locations"][0]["shelves"][0]["drawers"][0]["bins"]
    item = admin_client.post(
        "/api/v1/items",
        json={
            "name": "Drawer Detail Item",
            "manufacturer": "QA Labs",
            "category_id": meta["categories"][0]["id"],
            "item_type_id": meta["item_types"][0]["id"],
            "unit": "pcs",
            "location_id": location["id"],
            "shelf_id": shelf["id"],
            "drawer_id": drawer["id"],
            "bin_id": drawer_bins[1]["id"],
        },
    )
    assert item.status_code == 200, item.text

    detail = admin_client.get(f"/api/v1/storage/drawers/{drawer['id']}")
    assert detail.status_code == 200, detail.text
    payload = detail.json()
    assert payload["bin_count"] == 2
    assert [bin_entry["code"] for bin_entry in payload["bins"]] == ["1", "2"]
    assert payload["items"][0]["location_id"] == location["id"]
    assert payload["items"][0]["shelf_id"] == shelf["id"]
    assert payload["items"][0]["drawer_id"] == drawer["id"]
    assert payload["items"][0]["bin_id"] == drawer_bins[1]["id"]

    adjust_url = f"/api/v1/admin/storage/drawers/{drawer['id']}/bins/adjust"
    stale = admin_client.post(adjust_url, json={"target_count": 1, "expected_count": 0})
    assert stale.status_code == 409, stale.text
    assert stale.json()["error"]["code"] == "STORAGE_BIN_COUNT_CHANGED"

    increased = admin_client.post(adjust_url, json={"target_count": 3, "expected_count": 2})
    assert increased.status_code == 200, increased.text
    expanded = admin_client.get(f"/api/v1/storage/drawers/{drawer['id']}").json()
    assert expanded["bin_count"] == 3
    assert [bin_entry["id"] for bin_entry in expanded["bins"][:2]] == [bin_entry["id"] for bin_entry in drawer_bins]
    assert expanded["items"][0]["bin_id"] == drawer_bins[1]["id"]

    reduced = admin_client.post(adjust_url, json={"target_count": 2, "expected_count": 3})
    assert reduced.status_code == 200, reduced.text
    assert reduced.json()["count"] == 2


def test_drawer_bin_reduction_blocks_if_any_removed_bin_is_occupied(admin_client):
    meta = admin_client.get("/api/v1/meta").json()
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Incoming Lager", "code": "IL"}).json()
    shelf = admin_client.post("/api/v1/admin/storage/shelves", json={"location_id": location["id"], "code": "AA", "label": "Incoming-AA"}).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "01"}).json()
    increased = admin_client.post(f"/api/v1/admin/storage/drawers/{drawer['id']}/bins/adjust", json={"target_count": 3})
    assert increased.status_code == 200

    overview = admin_client.get("/api/v1/admin/storage/overview").json()
    drawer_bins = overview["locations"][0]["shelves"][0]["drawers"][0]["bins"]
    item = admin_client.post(
        "/api/v1/items",
        json={
            "name": "Drawer Bin Item",
            "manufacturer": "QA Labs",
            "category_id": meta["categories"][0]["id"],
            "item_type_id": meta["item_types"][0]["id"],
            "unit": "pcs",
            "location_id": location["id"],
            "shelf_id": shelf["id"],
            "drawer_id": drawer["id"],
            "bin_id": drawer_bins[2]["id"],
        },
    )
    assert item.status_code == 200, item.text

    reduced = admin_client.post(f"/api/v1/admin/storage/drawers/{drawer['id']}/bins/adjust", json={"target_count": 1})
    assert reduced.status_code == 409, reduced.text
    assert reduced.json()["error"]["code"] == "STORAGE_BINS_OCCUPIED"

    item_detail = admin_client.get(f"/api/v1/items/{item.json()['id']}")
    assert item_detail.status_code == 200
    payload = item_detail.json()
    assert payload["status"] == "STORED"
    assert payload["storage"]["drawer"]["id"] == drawer["id"]
    assert payload["storage"]["bin"]["id"] == drawer_bins[2]["id"]
    detail = admin_client.get(f"/api/v1/storage/drawers/{drawer['id']}").json()
    assert detail["bins"] == drawer_bins


def test_drawer_bin_reduction_removes_highest_numeric_codes_first(admin_client):
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Numeric bins"}).json()
    shelf = admin_client.post("/api/v1/admin/storage/shelves", json={"location_id": location["id"], "code": "A"}).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "01"}).json()
    adjust_url = f"/api/v1/admin/storage/drawers/{drawer['id']}/bins/adjust"
    assert admin_client.post(adjust_url, json={"target_count": 12}).status_code == 200
    assert admin_client.post(adjust_url, json={"target_count": 9}).status_code == 200
    detail = admin_client.get(f"/api/v1/storage/drawers/{drawer['id']}").json()
    assert [bin_entry["code"] for bin_entry in detail["bins"]] == [str(i) for i in range(1, 10)]


def test_delete_location_requires_force_when_shelves_exist(admin_client):
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Delete Lager", "code": "DEL"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={"location_id": location["id"], "code": "AA", "label": "Delete-AA"},
    ).json()

    blocked = admin_client.delete(f"/api/v1/admin/storage/locations/{location['id']}")
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "STORAGE_LOCATION_DELETE_CONFIRM_REQUIRED"

    deleted = admin_client.delete(f"/api/v1/admin/storage/locations/{location['id']}?force=true")
    assert deleted.status_code == 200

    overview = admin_client.get("/api/v1/admin/storage/overview").json()
    assert all(existing["id"] != location["id"] for existing in overview["locations"])


def test_delete_location_blocked_when_items_assigned(admin_client):
    meta = admin_client.get("/api/v1/meta").json()
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Assigned Lager", "code": "ASG"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={"location_id": location["id"], "code": "AA", "label": "Assigned-AA"},
    ).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "01"}).json()
    item = admin_client.post(
        "/api/v1/items",
        json={
            "name": "Assigned Item",
            "category_id": meta["categories"][0]["id"],
            "item_type_id": meta["item_types"][0]["id"],
            "location_id": location["id"],
            "shelf_id": shelf["id"],
            "drawer_id": drawer["id"],
        },
    )
    assert item.status_code == 200

    blocked = admin_client.delete(f"/api/v1/admin/storage/locations/{location['id']}?force=true")
    assert blocked.status_code == 409
    assert blocked.json()["error"]["code"] == "STORAGE_LOCATION_DELETE_BLOCKED"


def test_attribute_key_must_be_english_snake_case(admin_client):
    response = admin_client.post(
        "/api/v1/attribute-sets",
        json={
            "name": "invalid_keys",
            "attributes": [{"key": "Spannung-A", "label": "Voltage", "data_type": "TEXT", "required": False, "position": 0}],
        },
    )
    assert response.status_code == 422
    assert response.json()["error"]["code"] == "ATTRIBUTE_KEY_INVALID"


def test_attribute_resolution_across_category_type_and_combination_scopes(admin_client):
    meta = admin_client.get("/api/v1/meta").json()
    category_id = meta["categories"][0]["id"]
    item_type_id = meta["item_types"][0]["id"]

    category_set = admin_client.post(
        "/api/v1/attribute-sets",
        json={
            "name": "category_only",
            "attributes": [{"key": "material", "label": "Material", "data_type": "TEXT", "required": True, "position": 0}],
        },
    ).json()
    type_set = admin_client.post(
        "/api/v1/attribute-sets",
        json={
            "name": "type_only",
            "attributes": [{"key": "ip_rating", "label": "IP Rating", "data_type": "TEXT", "required": True, "position": 0}],
        },
    ).json()
    combo_set = admin_client.post(
        "/api/v1/attribute-sets",
        json={
            "name": "combo_only",
            "attributes": [{"key": "torque", "label": "Torque", "data_type": "NUMBER", "required": True, "position": 0}],
        },
    ).json()

    assert admin_client.post(f"/api/v1/attribute-sets/{category_set['id']}/assignments", json={"category_id": category_id}).status_code == 200
    assert admin_client.post(f"/api/v1/attribute-sets/{type_set['id']}/assignments", json={"item_type_id": item_type_id}).status_code == 200
    assert admin_client.post(
        f"/api/v1/attribute-sets/{combo_set['id']}/assignments",
        json={"category_id": category_id, "item_type_id": item_type_id},
    ).status_code == 200

    item = create_item(admin_client)
    detail = admin_client.get(f"/api/v1/items/{item['id']}").json()
    missing = set(detail["missing_required_attributes"])
    assert {"voltage", "material", "ip_rating", "torque"}.issubset(missing)


def test_csv_validate_and_apply(writer_client, admin_client):
    csv_data = b"name,manufacturer,description,category,item_type,unit,minimum_stock,location,shelf,drawer,bin\nFuse,ABB,Item,Elektronik,Sicherung,pcs,1,Main,A,D1,B1\n"
    validate = writer_client.post(
        "/api/v1/import/items/csv/validate",
        files={"file": ("items.csv", BytesIO(csv_data), "text/csv")},
    )
    assert validate.status_code == 200
    assert validate.json()["is_valid"] is True

    uploaded = writer_client.post(
        "/api/v1/import/items/csv",
        files={"file": ("items.csv", BytesIO(csv_data), "text/csv")},
    )
    run_id = uploaded.json()["id"]
    apply_response = admin_client.post(f"/api/v1/import/items/csv/apply/{run_id}")
    assert apply_response.status_code == 200
    items = admin_client.get("/api/v1/items").json()
    assert any(entry["name"] == "Fuse" for entry in items)


def test_label_export_for_item(admin_client):
    item = create_item(admin_client)
    export = admin_client.post("/api/v1/export/labels/csv", json={"target_type": "ITEM"})
    assert export.status_code == 200
    assert export.json()["type"] == "CSV_LABEL_EXPORT"


def test_label_export_for_shelf_and_drawer_links(admin_client):
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Label Lager", "code": "LBL"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={"location_id": location["id"], "code": "AA", "label": "Kleinteilemagazin-AA"},
    ).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "01"}).json()
    item = admin_client.post(
        "/api/v1/items",
        json={
            "name": "Label Item",
            "manufacturer": "Maker",
            "category_id": admin_client.get("/api/v1/meta").json()["categories"][0]["id"],
            "item_type_id": admin_client.get("/api/v1/meta").json()["item_types"][0]["id"],
            "location_id": location["id"],
            "shelf_id": shelf["id"],
            "drawer_id": drawer["id"],
        },
    ).json()
    assert item["storage"]["drawer"]["code"] == "01"

    shelf_export = admin_client.post("/api/v1/export/labels/csv", json={"target_type": "SHELF"}).json()
    drawer_export = admin_client.post("/api/v1/export/labels/csv", json={"target_type": "DRAWER"}).json()

    shelf_csv = (Path(settings.upload_dir) / shelf_export["stored_file_path"]).read_text()
    drawer_csv = (Path(settings.upload_dir) / drawer_export["stored_file_path"]).read_text()
    assert f"/storage/shelves/{shelf['id']}" in shelf_csv
    assert "LBL / AA / Kleinteilemagazin-AA" in shelf_csv
    assert f"/storage/drawers/{drawer['id']}" in drawer_csv
    assert "LBL / AA / 01" in drawer_csv


def test_brother_ptouch_label_export_all_uses_semicolon_and_absolute_urls(admin_client):
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "P-touch Lager", "code": "PT"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={"location_id": location["id"], "code": "AA", "label": "Kleinteilemagazin-AA"},
    ).json()
    drawer = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf["id"], "code": "01"}).json()

    export = admin_client.post(
        "/api/v1/export/labels/brother-p-touch/csv",
        json={"web_origin": "http://lager.local/", "scope": "ALL"},
    )
    assert export.status_code == 200, export.text
    csv_text = (Path(settings.upload_dir) / export.json()["stored_file_path"]).read_text()

    assert csv_text.splitlines()[0] == "Type;URL zum Drawer/Shelf;Shelf Code;Drawer Code;Label"
    assert f"Shelf;http://lager.local/storage/shelves/{shelf['id']};AA;;Kleinteilemagazin-AA" in csv_text
    assert f"Drawer;http://lager.local/storage/drawers/{drawer['id']};AA;AA-01;Drawer-01" in csv_text


def test_brother_ptouch_label_export_scopes_shelves_and_drawers(admin_client):
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Scope Lager", "code": "SCP"}).json()
    shelf_one = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={"location_id": location["id"], "code": "AA", "label": "Scope-AA"},
    ).json()
    shelf_two = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={"location_id": location["id"], "code": "BA", "label": "Scope-BA"},
    ).json()
    drawer_one = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf_one["id"], "code": "01"}).json()
    drawer_two = admin_client.post("/api/v1/admin/storage/drawers", json={"shelf_id": shelf_two["id"], "code": "02"}).json()

    shelf_export = admin_client.post(
        "/api/v1/export/labels/brother-p-touch/csv",
        json={"web_origin": "http://lager.local", "scope": "SHELVES", "shelf_ids": [shelf_one["id"]]},
    )
    assert shelf_export.status_code == 200, shelf_export.text
    shelf_csv = (Path(settings.upload_dir) / shelf_export.json()["stored_file_path"]).read_text()
    assert f"Shelf;http://lager.local/storage/shelves/{shelf_one['id']};AA;;Scope-AA" in shelf_csv
    assert f"Drawer;http://lager.local/storage/drawers/{drawer_one['id']};AA;AA-01;Drawer-01" in shelf_csv
    assert drawer_two["id"] not in shelf_csv

    drawer_export = admin_client.post(
        "/api/v1/export/labels/brother-p-touch/csv",
        json={"web_origin": "http://lager.local", "scope": "DRAWERS", "drawer_ids": [drawer_two["id"]]},
    )
    assert drawer_export.status_code == 200, drawer_export.text
    drawer_csv = (Path(settings.upload_dir) / drawer_export.json()["stored_file_path"]).read_text()
    assert f"Drawer;http://lager.local/storage/drawers/{drawer_two['id']};BA;BA-02;Drawer-02" in drawer_csv
    assert f"storage/shelves/{shelf_two['id']}" not in drawer_csv


def test_brother_ptouch_label_export_requires_selection_for_scoped_exports(admin_client):
    response = admin_client.post(
        "/api/v1/export/labels/brother-p-touch/csv",
        json={"web_origin": "http://lager.local", "scope": "SHELVES"},
    )
    assert response.status_code == 400


def test_brother_ptouch_label_export_rejects_invalid_scope(admin_client):
    response = admin_client.post(
        "/api/v1/export/labels/brother-p-touch/csv",
        json={"web_origin": "http://lager.local", "scope": "INVALID"},
    )
    assert response.status_code == 400


def test_bulk_drawer_creation_from_range(admin_client):
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Bulk Lager", "code": "BLK"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={"location_id": location["id"], "code": "AA", "label": "Kleinteilemagazin-AA"},
    ).json()

    response = admin_client.post(
        "/api/v1/admin/storage/drawers/bulk",
        json={"shelf_id": shelf["id"], "code_range": "01-03"},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["count"] == 3
    assert [entry["code"] for entry in payload["drawers"]] == ["01", "02", "03"]

    overview = admin_client.get("/api/v1/admin/storage/overview")
    assert overview.status_code == 200
    drawer_codes = overview.json()["locations"][0]["shelves"][0]["drawers"]
    assert [entry["code"] for entry in drawer_codes] == ["01", "02", "03"]


def test_delete_shelf_moves_assigned_items_to_incoming(admin_client):
    meta = admin_client.get("/api/v1/meta").json()
    location = admin_client.post("/api/v1/admin/storage/locations", json={"name": "Delete Lager", "code": "DEL"}).json()
    shelf = admin_client.post(
        "/api/v1/admin/storage/shelves",
        json={"location_id": location["id"], "code": "AA", "label": "Kleinteilemagazin-AA"},
    ).json()
    item = admin_client.post(
        "/api/v1/items",
        json={
            "name": "Incoming Item",
            "manufacturer": "Maker",
            "category_id": meta["categories"][0]["id"],
            "item_type_id": meta["item_types"][0]["id"],
            "location_id": location["id"],
            "shelf_id": shelf["id"],
        },
    ).json()
    assert item["status"] == "STORED"
    deleted = admin_client.delete(f"/api/v1/admin/storage/shelves/{shelf['id']}")
    assert deleted.status_code == 200, deleted.text

    detail = admin_client.get(f"/api/v1/items/{item['id']}")
    assert detail.status_code == 200
    payload = detail.json()
    assert payload["status"] == "INCOMING"
    assert payload["storage"]["location"]["id"] == location["id"]
    assert payload["storage"]["shelf"] is None
    assert payload["storage"]["drawer"] is None
    assert payload["storage"]["bin"] is None


def test_ai_endpoint_without_api_key(writer_client, monkeypatch):
    monkeypatch.setattr(settings, "ai_count_provider", "openai")
    monkeypatch.setattr(settings, "openai_api_key", None)
    response = writer_client.post(
        "/api/v1/ai/count-from-image",
        files={"file": ("test.png", BytesIO(b"abc"), "image/png")},
    )
    assert response.status_code == 503


def test_ai_endpoint_with_opencv_provider_without_api_key(writer_client, monkeypatch):
    monkeypatch.setattr(settings, "ai_count_provider", "opencv")
    monkeypatch.setattr(settings, "openai_api_key", None)
    image_bytes, expected_count = _build_synthetic_count_image_bytes()

    response = writer_client.post(
        "/api/v1/ai/count-from-image",
        files={"file": ("synthetic.png", BytesIO(image_bytes), "image/png")},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["status"] == "COMPLETED"
    assert payload["result_count"] == expected_count


def test_ai_endpoint_with_count_ml_provider_override_returns_metadata(writer_client, monkeypatch, tmp_path):
    model_path = tmp_path / "count-regressor.user22.pkl"
    _build_test_count_ml_model(model_path, predicted_count=22)

    monkeypatch.setattr(settings, "ai_count_provider", "openai")
    monkeypatch.setattr(settings, "count_ml_model_path", str(model_path))
    monkeypatch.setattr(settings, "openai_api_key", None)
    image_bytes, _ = _build_synthetic_count_image_bytes()

    response = writer_client.post(
        "/api/v1/ai/count-from-image?provider=count_ml",
        files={"file": ("synthetic.png", BytesIO(image_bytes), "image/png")},
    )
    assert response.status_code == 200, response.text
    payload = response.json()
    assert payload["status"] == "COMPLETED"
    assert payload["result_count"] == 22
    assert payload["provider"] == "count_ml"
    assert payload["model_version"] == "test-model-v1"
    assert payload["trained_at"] == "2026-04-10T12:00:00Z"
    assert isinstance(payload["meta"], dict)


def test_ai_endpoint_with_count_ml_provider_missing_model_returns_503(writer_client, monkeypatch):
    monkeypatch.setattr(settings, "ai_count_provider", "count_ml")
    monkeypatch.setattr(settings, "count_ml_model_path", "/tmp/not-there-count-model.pkl")
    image_bytes, _ = _build_synthetic_count_image_bytes()

    response = writer_client.post(
        "/api/v1/ai/count-from-image",
        files={"file": ("synthetic.png", BytesIO(image_bytes), "image/png")},
    )
    assert response.status_code == 503, response.text
    payload = response.json()["error"]
    assert payload["code"] == "AI_FEATURE_UNAVAILABLE"
    assert "model" in payload["message"].lower()


def test_ai_endpoint_rejects_unknown_provider(writer_client, monkeypatch):
    monkeypatch.setattr(settings, "ai_count_provider", "unknown-provider")
    response = writer_client.post(
        "/api/v1/ai/count-from-image",
        files={"file": ("test.png", BytesIO(b"abc"), "image/png")},
    )
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "AI_FEATURE_UNAVAILABLE"


def test_admin_ai_training_upload_and_run(admin_client, monkeypatch, tmp_path):
    model_path = tmp_path / "count-regressor.user22.pkl"
    reports_dir = tmp_path / "reports"
    monkeypatch.setattr(settings, "count_ml_model_path", str(model_path))
    monkeypatch.setattr(settings, "count_ml_reports_dir", str(reports_dir))

    image_bytes, _ = _build_synthetic_count_image_bytes()
    for index in range(6):
        response = admin_client.post(
            "/api/v1/admin/ai-training/samples",
            data={"count": "22"},
            files=[("files", (f"sample-{index}.png", BytesIO(image_bytes), "image/png"))],
        )
        assert response.status_code == 200, response.text
        assert len(response.json()["samples"]) == 1

    list_samples = admin_client.get("/api/v1/admin/ai-training/samples")
    assert list_samples.status_code == 200, list_samples.text
    assert len(list_samples.json()) >= 6

    run_response = admin_client.post(
        "/api/v1/admin/ai-training/runs",
        json={"gate_exact_min": 0.0, "image_sizes": [64], "k_values": [1]},
    )
    assert run_response.status_code == 200, run_response.text
    run = run_response.json()["run"]
    assert run["status"] == "SUCCESS"
    assert run["promoted"] is True
    assert run["gate_passed"] is True
    assert run["summary_json"]["stage"] == "COMPLETED"
    assert Path(run["active_model_path"]).exists()
    assert Path(run["report_path"]).exists()

    runs_response = admin_client.get("/api/v1/admin/ai-training/runs")
    assert runs_response.status_code == 200
    assert len(runs_response.json()) >= 1


def test_non_admin_cannot_access_ai_training_endpoints(client):
    assert client.post("/api/v1/auth/login", json={"email": "viewer@example.com", "password": "secret"}).status_code == 200
    image_bytes, _ = _build_synthetic_count_image_bytes()

    upload = client.post(
        "/api/v1/admin/ai-training/samples",
        data={"count": "11"},
        files=[("files", ("sample.png", BytesIO(image_bytes), "image/png"))],
    )
    assert upload.status_code == 403
    assert client.get("/api/v1/admin/ai-training/samples").status_code == 403
    assert client.get("/api/v1/admin/ai-training/runs").status_code == 403
    assert client.post("/api/v1/admin/ai-training/runs", json={"gate_exact_min": 0.95}).status_code == 403
