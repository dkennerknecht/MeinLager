from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.core.database import Base, get_db
from app.core.security import hash_password, normalize_email
from app.main import app
from app.models.category import Category, ItemType
from app.models.import_export import SuggestionCatalog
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


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(autouse=True)
def setup_database(tmp_path):
    settings.upload_dir = str(tmp_path / "uploads")
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    admin_role = Role(name="ADMIN")
    write_role = Role(name="WRITE")
    read_role = Role(name="READ")
    db.add_all([admin_role, write_role, read_role])
    db.flush()

    admin = User(email=normalize_email("admin@example.com"), password_hash=hash_password("secret"), is_active=True)
    writer = User(email=normalize_email("writer@example.com"), password_hash=hash_password("secret"), is_active=True)
    db.add_all([admin, writer])
    db.flush()
    db.add_all(
        [
            UserRole(user_id=admin.id, role_id=admin_role.id),
            UserRole(user_id=writer.id, role_id=write_role.id),
        ]
    )
    category = Category(name="Elektronik", icon_name="plug")
    item_type = ItemType(name="Sicherung", icon_name="shield")
    catalog = SuggestionCatalog(key="colors", label="Colors", normalization_mode="CASE_INSENSITIVE")
    db.add_all([category, item_type, catalog])
    db.flush()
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
