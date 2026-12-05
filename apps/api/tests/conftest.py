import os
from collections.abc import Generator
from contextlib import chdir
from tempfile import TemporaryDirectory
from unittest.mock import patch

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

# Settings are cached at first import, before pytest can run any fixtures.
with TemporaryDirectory() as empty_cwd, chdir(empty_cwd), patch.dict(
    os.environ,
    {
        "DATABASE_URL": "sqlite://",
        "ENVIRONMENT": "test",
        "SESSION_SECRET": "not-a-production-secret",
        **(
            {"OPENAI_API_KEY": os.environ["OPENAI_API_KEY"]}
            if os.environ.get("RUN_OPENAI_LIVE_TESTS") == "1" and "OPENAI_API_KEY" in os.environ
            else {}
        ),
    },
    clear=True,
):
    from app.core.config import settings

from app.core.database import Base, get_db
from app.core.security import hash_password, normalize_email
from app.main import app
from app.models.category import Category, ItemType
from app.models.import_export import SuggestionCatalog, SuggestionCatalogValue
from app.models.role import Role, UserRole
from app.models.technical_fields import Attribute, AttributeDataType, AttributeSet, AttributeSetAssignment
from app.models.user import User


SQLALCHEMY_DATABASE_URL = "sqlite://"
engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    connect_args={"check_same_thread": False},
    poolclass=StaticPool,
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def override_get_db() -> Generator:
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture(autouse=True)
def setup_database(tmp_path, monkeypatch):
    upload_dir = tmp_path / "uploads"
    upload_dir.mkdir()
    monkeypatch.setattr(settings, "upload_dir", str(upload_dir))
    monkeypatch.setattr(settings, "attachment_dir", str(tmp_path / "attachments"))
    monkeypatch.setattr(settings, "backup_dir", str(tmp_path / "backups"))
    monkeypatch.setattr(settings, "count_ml_model_path", str(tmp_path / "model.pkl"))
    monkeypatch.setattr(settings, "count_ml_reports_dir", str(tmp_path / "reports"))
    monkeypatch.setitem(app.dependency_overrides, get_db, override_get_db)
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    admin_role = Role(name="ADMINISTRATOR")
    write_role = Role(name="EDITOR")
    read_role = Role(name="VIEWER")
    db.add_all([admin_role, write_role, read_role])
    db.flush()

    admin = User(email=normalize_email("admin@example.com"), password_hash=hash_password("secret"), is_active=True)
    writer = User(email=normalize_email("writer@example.com"), password_hash=hash_password("secret"), is_active=True)
    viewer = User(email=normalize_email("viewer@example.com"), password_hash=hash_password("secret"), is_active=True)
    db.add_all([admin, writer, viewer])
    db.flush()
    db.add_all(
        [
            UserRole(user_id=admin.id, role_id=admin_role.id),
            UserRole(user_id=writer.id, role_id=write_role.id),
            UserRole(user_id=viewer.id, role_id=read_role.id),
        ]
    )
    category = Category(name="Elektronik", icon_name="plug")
    item_type = ItemType(name="Sicherung", icon_name="shield")
    color_catalog = SuggestionCatalog(key="colors", label="Colors", normalization_mode="CASE_INSENSITIVE")
    manufacturer_catalog = SuggestionCatalog(key="manufacturers", label="Manufacturers", normalization_mode="CASE_INSENSITIVE")
    units_catalog = SuggestionCatalog(key="units", label="Units", normalization_mode="CASE_INSENSITIVE")
    db.add_all([category, item_type, color_catalog, manufacturer_catalog, units_catalog])
    db.flush()
    db.add_all(
        [
            SuggestionCatalogValue(
                catalog_id=manufacturer_catalog.id,
                canonical_value="Waveshare",
                normalized_value="waveshare",
                is_active=True,
            ),
            SuggestionCatalogValue(
                catalog_id=units_catalog.id,
                canonical_value="pcs",
                normalized_value="pcs",
                is_active=True,
            ),
            SuggestionCatalogValue(
                catalog_id=units_catalog.id,
                canonical_value="set",
                normalized_value="set",
                is_active=True,
            ),
        ]
    )
    attribute_set = AttributeSet(name="electrical", description="Electrical base attributes")
    db.add(attribute_set)
    db.flush()
    voltage = Attribute(
        attribute_set_id=attribute_set.id,
        key="voltage",
        label="Voltage",
        data_type=AttributeDataType.NUMBER,
        required=True,
        position=1,
    )
    color = Attribute(
        attribute_set_id=attribute_set.id,
        key="color",
        label="Color",
        data_type=AttributeDataType.TEXT,
        required=False,
        position=2,
    )
    db.add_all([voltage, color])
    db.flush()
    db.add(AttributeSetAssignment(attribute_set_id=attribute_set.id, category_id=category.id, item_type_id=item_type.id, position=1))
    db.commit()
    db.close()


@pytest.fixture
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def admin_client(client: TestClient):
    response = client.post("/api/v1/auth/login", json={"email": "admin@example.com", "password": "secret"})
    assert response.status_code == 200
    return client


@pytest.fixture
def writer_client(client: TestClient):
    response = client.post("/api/v1/auth/login", json={"email": "writer@example.com", "password": "secret"})
    assert response.status_code == 200
    return client


@pytest.fixture
def viewer_client(client: TestClient):
    response = client.post("/api/v1/auth/login", json={"email": "viewer@example.com", "password": "secret"})
    assert response.status_code == 200
    return client


@pytest.fixture
def db_session():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()
