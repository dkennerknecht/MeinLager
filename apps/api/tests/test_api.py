from io import BytesIO
from pathlib import Path

from app.core.config import settings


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


def test_login_success(client):
    response = client.post("/api/v1/auth/login", json={"email": "admin@example.com", "password": "secret"})
    assert response.status_code == 200
    assert response.json()["user"]["email"] == "admin@example.com"


def test_login_fail(client):
    response = client.post("/api/v1/auth/login", json={"email": "admin@example.com", "password": "wrong"})
    assert response.status_code == 401


def test_item_create(writer_client):
    payload = create_item(writer_client)
    assert payload["name"] == "Sicherung 10A"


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
    assert response.json()[0]["value"] == "Wago"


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


def test_finalize_not_possible_twice(writer_client):
    item = create_item(writer_client)
    session = writer_client.post("/api/v1/inventory/sessions", json={"name": "Mai"}).json()
    writer_client.post(f"/api/v1/inventory/sessions/{session['id']}/rows", json=[{"item_id": item["id"]}])
    assert writer_client.post(f"/api/v1/inventory/sessions/{session['id']}/finalize").status_code == 200
    assert writer_client.post(f"/api/v1/inventory/sessions/{session['id']}/finalize").status_code == 409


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
    bin_entry = admin_client.post("/api/v1/admin/storage/bins", json={"drawer_id": drawer["id"], "code": "B1"}).json()
    assert bin_entry["code"] == "B1"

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
        json={"location_id": location["id"], "code": "S1", "level_code": "L2", "row_code": "R3"},
    ).json()
    drawer = admin_client.post(
        "/api/v1/admin/storage/drawers",
        json={"shelf_id": shelf["id"], "code": "D9", "label": "Drawer 9"},
    ).json()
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
    assert item["storage"]["drawer"]["code"] == "D9"

    shelf_export = admin_client.post("/api/v1/export/labels/csv", json={"target_type": "SHELF"}).json()
    drawer_export = admin_client.post("/api/v1/export/labels/csv", json={"target_type": "DRAWER"}).json()

    shelf_csv = (Path(settings.upload_dir) / shelf_export["stored_file_path"]).read_text()
    drawer_csv = (Path(settings.upload_dir) / drawer_export["stored_file_path"]).read_text()
    assert f"/storage/shelves/{shelf['id']}" in shelf_csv
    assert "LBL / S1 / L2 / R3" in shelf_csv
    assert f"/storage/drawers/{drawer['id']}" in drawer_csv
    assert "LBL / S1 / D9" in drawer_csv


def test_ai_endpoint_without_api_key(writer_client):
    response = writer_client.post(
        "/api/v1/ai/count-from-image",
        files={"file": ("test.png", BytesIO(b"abc"), "image/png")},
    )
    assert response.status_code == 503
