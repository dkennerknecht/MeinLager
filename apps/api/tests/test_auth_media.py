from base64 import b64decode
from datetime import UTC, datetime, timedelta

from sqlalchemy import select

from app.core.config import settings
from app.core.security import session_token_digest
from app.models.auth_session import AuthSession


SESSION = "/api/v1/auth/session"
LOGIN = "/api/v1/auth/login"
LOGOUT = "/api/v1/auth/logout"
PNG = b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAAAAAA6fptVAAAACklEQVQIHWP4DwABAQEANl9ngAAAAABJRU5ErkJggg==")


def _login(client, email="writer@example.com", password="secret"):
    response = client.post(LOGIN, json={"email": email, "password": password})
    assert response.status_code == 200, response.text
    return response, client.cookies[settings.session_cookie_name]


def _cookie(token):
    return {"Cookie": f"{settings.session_cookie_name}={token}"}


def test_session_uses_configured_cookie_and_enforces_server_expiry(client, db_session, monkeypatch):
    monkeypatch.setattr(settings, "session_cookie_name", "custom_session")
    monkeypatch.setattr(settings, "session_ttl_seconds", 123)
    monkeypatch.setattr(settings, "session_cookie_secure", True)
    response, token = _login(client)
    set_cookie = response.headers["set-cookie"]
    assert set_cookie.startswith("custom_session=")
    for attribute in ("Max-Age=123", "HttpOnly", "Secure", "SameSite=lax", "Path=/"):
        assert attribute in set_cookie

    stored = db_session.scalar(select(AuthSession))
    assert stored.token_digest == session_token_digest(token) != token
    assert client.get(f"https://testserver{SESSION}").status_code == 200
    assert client.get(SESSION, headers=_cookie("legacy.signed.cookie")).status_code == 401
    stored.expires_at = datetime.now(UTC) - timedelta(seconds=1)
    db_session.commit()
    assert client.get(SESSION, headers=_cookie(token)).status_code == 401


def test_logout_revokes_only_presented_session_and_is_idempotent(client):
    _, first = _login(client)
    client.cookies.clear()
    _, second = _login(client)
    assert first != second
    assert client.get(SESSION, headers=_cookie(first)).status_code == 200
    assert client.post(LOGOUT, headers=_cookie(first)).status_code == 200
    assert client.get(SESSION, headers=_cookie(first)).status_code == 401
    assert client.get(SESSION, headers=_cookie(second)).status_code == 200
    assert client.post(LOGOUT, headers=_cookie(first)).status_code == 200
    assert client.post(LOGOUT).status_code == 200
    assert client.get(SESSION).status_code == 401


def test_login_replaces_existing_browser_session(client):
    _, first = _login(client)
    _, second = _login(client)
    assert first != second
    assert client.get(SESSION, headers=_cookie(first)).status_code == 401
    assert client.get(SESSION).status_code == 200


def test_password_change_rotates_current_session_and_revokes_other_sessions(client):
    _, other_token = _login(client)
    client.cookies.clear()
    _, old_token = _login(client)
    change = client.post(
        "/api/v1/users/me/password", json={"current_password": "secret", "new_password": "new-password"}
    )
    assert change.status_code == 200, change.text
    assert client.cookies[settings.session_cookie_name] not in {old_token, other_token}
    assert client.get(SESSION).status_code == 200
    for token in (old_token, other_token):
        assert client.get(SESSION, headers=_cookie(token)).status_code == 401
    assert client.post(LOGIN, json={"email": "writer@example.com", "password": "secret"}).status_code == 401


def test_admin_password_reset_and_deactivation_revoke_target_sessions(client):
    writer, old_token = _login(client)
    user_path = f"/api/v1/admin/users/{writer.json()['user']['id']}"
    client.cookies.clear()
    _, admin_token = _login(client, "admin@example.com")

    reset = client.post(f"{user_path}/password", json={"new_password": "new-password", "must_change_password": False})
    assert reset.status_code == 200, reset.text
    assert client.get(SESSION, headers=_cookie(old_token)).status_code == 401

    client.cookies.clear()
    _, new_token = _login(client, password="new-password")
    assert client.post(f"{user_path}/deactivate", headers=_cookie(admin_token)).status_code == 200
    assert client.post(f"{user_path}/activate", headers=_cookie(admin_token)).status_code == 200
    assert client.get(SESSION, headers=_cookie(new_token)).status_code == 401
    assert client.get(SESSION, headers=_cookie(admin_token)).status_code == 200


def test_uploads_require_auth_and_serve_only_registered_safe_images(writer_client):
    meta = writer_client.get("/api/v1/meta").json()
    item = writer_client.post(
        "/api/v1/items",
        json={"name": "Test item", "category_id": meta["categories"][0]["id"], "item_type_id": meta["item_types"][0]["id"]},
    )
    assert item.status_code == 200, item.text
    upload = writer_client.post(
        f"/api/v1/items/{item.json()['id']}/images",
        files=[("files", ("misleading.html", PNG, "image/png")), ("files", ("bad.png", b"not an image", "image/png"))],
    )
    assert upload.status_code == 200, upload.text
    uploaded, invalid = upload.json()
    image_url = f"/uploads/{uploaded['relative_path']}"
    path = settings.upload_root / uploaded["relative_path"]
    path.with_name("unregistered.png").write_bytes(PNG)

    image = writer_client.get(image_url)
    assert image.status_code == 200 and image.content == PNG
    assert image.headers["content-type"] == "image/png"
    assert image.headers["cache-control"] == "private, no-store"
    assert image.headers["x-content-type-options"] == "nosniff"
    assert writer_client.head(image_url).status_code == 200
    assert writer_client.get(f"/uploads/{invalid['relative_path']}").status_code == 404
    assert writer_client.get(f"{image_url.rsplit('/', 1)[0]}/unregistered.png").status_code == 404

    private_file = settings.upload_root / "ai-training" / "sample.png"
    private_file.parent.mkdir()
    private_file.write_bytes(PNG)
    assert writer_client.get("/uploads/ai-training/sample.png").status_code == 404
    assert writer_client.get(f"/uploads/items/{item.json()['id']}/%2e%2e%2f%2e%2e%2fai-training%2fsample.png").status_code == 404
    path.unlink()
    path.symlink_to(private_file)
    assert writer_client.get(image_url).status_code == 404

    writer_client.cookies.clear()
    assert writer_client.get(image_url).status_code == 401
    assert writer_client.head(image_url).status_code == 401


def test_avatar_is_private_to_owner_and_preserves_url(writer_client):
    upload = writer_client.post("/api/v1/users/me/avatar", files={"file": ("avatar.png", PNG, "image/png")})
    assert upload.status_code == 200, upload.text
    avatar_url = upload.json()["avatar_url"]
    assert avatar_url.startswith("/uploads/avatars/")
    assert writer_client.get(avatar_url).content == PNG
    writer_client.cookies.clear()
    assert writer_client.get(avatar_url).status_code == 401
    _login(writer_client, "viewer@example.com")
    assert writer_client.get(avatar_url).status_code == 404


def test_export_download_requires_owner_and_imports_stay_private(writer_client):
    upload = writer_client.post("/api/v1/import/items/csv", files={"file": ("items.csv", b"name\nTest\n", "text/csv")})
    assert upload.status_code == 200, upload.text
    assert writer_client.get(f"/uploads/{upload.json()['stored_file_path']}").status_code == 404

    export = writer_client.post("/api/v1/export/items/csv")
    assert export.status_code == 200, export.text
    run = export.json()
    download_url = f"/api/v1/export/runs/{run['id']}/download"
    response = writer_client.get(download_url)
    assert response.status_code == 200, response.text
    assert response.headers["content-type"].startswith("text/csv")
    assert response.headers["content-disposition"].startswith("attachment;")
    assert response.headers["cache-control"] == "private, no-store"
    assert writer_client.get(f"/uploads/{run['stored_file_path']}").status_code == 404

    writer_client.cookies.clear()
    assert writer_client.get(download_url).status_code == 401
    _login(writer_client, "viewer@example.com")
    assert writer_client.get(download_url).status_code == 404
