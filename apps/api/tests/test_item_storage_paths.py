import pytest

from app.models.storage import StorageBin, StorageDrawer, StorageLocation, StorageShelf


ITEMS = "/api/v1/items"


@pytest.fixture
def paths(db_session):
    db = db_session
    location = StorageLocation(name="Main")
    other_location = StorageLocation(name="Other")
    db.add_all([location, other_location])
    db.flush()
    shelf = StorageShelf(location_id=location.id, code="A")
    other_shelf = StorageShelf(location_id=location.id, code="B")
    db.add_all([shelf, other_shelf])
    db.flush()
    drawer = StorageDrawer(shelf_id=shelf.id, code="1")
    other_drawer = StorageDrawer(shelf_id=shelf.id, code="2")
    db.add_all([drawer, other_drawer])
    db.flush()
    drawer_bin = StorageBin(drawer_id=drawer.id, shelf_id=None, code="legacy")
    shelf_bin = StorageBin(drawer_id=None, shelf_id=shelf.id, code="direct")
    db.add_all([drawer_bin, shelf_bin])
    db.flush()
    ids = {
        "location": location.id, "other_location": other_location.id,
        "shelf": shelf.id, "other_shelf": other_shelf.id,
        "drawer": drawer.id, "other_drawer": other_drawer.id,
        "drawer_bin": drawer_bin.id, "shelf_bin": shelf_bin.id,
    }
    db.commit()
    return ids


@pytest.mark.parametrize(("bin_key", "ancestors"), [
    ("drawer_bin", {}),
    ("drawer_bin", {"location_id": "location", "shelf_id": "shelf"}),
    ("drawer_bin", {"location_id": "location", "shelf_id": "shelf", "drawer_id": "drawer"}),
    ("shelf_bin", {"location_id": "location", "shelf_id": "shelf"}),
])
def test_item_accepts_matching_or_omitted_ancestors(writer_client, paths, bin_key, ancestors):
    response = writer_client.post(ITEMS, json={
        "name": "Part", "bin_id": paths[bin_key], **{field: paths[key] for field, key in ancestors.items()},
    })
    assert response.status_code == 200, response.text
    assert response.json()["storage"]["bin"]["id"] == paths[bin_key]


@pytest.mark.parametrize(("bin_key", "field", "unrelated_key"), [
    ("drawer_bin", "drawer_id", "other_drawer"),
    ("drawer_bin", "shelf_id", "other_shelf"),
    ("drawer_bin", "location_id", "other_location"),
    ("shelf_bin", "drawer_id", "drawer"),
    ("shelf_bin", "location_id", "other_location"),
])
def test_item_rejects_unrelated_explicit_ancestors(writer_client, paths, bin_key, field, unrelated_key):
    response = writer_client.post(ITEMS, json={
        "name": "Part", "bin_id": paths[bin_key], field: paths[unrelated_key],
    })
    assert response.status_code == 400
    assert response.json()["error"]["code"] == "STORAGE_PATH_INVALID"


def test_item_patch_checks_the_merged_storage_path(writer_client, paths):
    response = writer_client.post(ITEMS, json={
        "name": "Part", "bin_id": paths["drawer_bin"], "drawer_id": paths["drawer"],
    })
    assert response.status_code == 200, response.text
    url = f"{ITEMS}/{response.json()['id']}"
    assert writer_client.patch(url, json={"bin_id": paths["shelf_bin"]}).status_code == 400
    updated = writer_client.patch(url, json={"bin_id": paths["shelf_bin"], "drawer_id": None})
    assert updated.status_code == 200, updated.text
    assert updated.json()["storage"]["drawer"] is None
