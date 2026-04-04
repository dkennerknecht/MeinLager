from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.dependencies import require_role
from app.schemas.meta import (
    CategoryCreate,
    CategoryResponse,
    CategoryUpdate,
    ItemTypeCreate,
    ItemTypeResponse,
    ItemTypeUpdate,
    ManufacturerSuggestion,
    MetaResponse,
    SuggestionCatalogCreate,
    SuggestionCatalogResponse,
    SuggestionCatalogValueCreate,
    SuggestionHitResponse,
)
from app.services.suggestion_service import SuggestionService

router = APIRouter(prefix="/api/v1", tags=["meta"])


@router.get("/meta", response_model=MetaResponse)
def get_meta(db: Session = Depends(get_db), _=Depends(require_role("READ"))) -> MetaResponse:
    meta = SuggestionService(db).list_meta()
    return MetaResponse(
        categories=[CategoryResponse(id=str(entry.id), name=entry.name, icon_name=entry.icon_name) for entry in meta["categories"]],
        item_types=[ItemTypeResponse(id=str(entry.id), name=entry.name, icon_name=entry.icon_name) for entry in meta["item_types"]],
    )


@router.get("/suggestions/manufacturers", response_model=list[ManufacturerSuggestion])
def suggest_manufacturers(q: str, db: Session = Depends(get_db), _=Depends(require_role("READ"))):
    return [ManufacturerSuggestion(value=value) for value in SuggestionService(db).suggest_manufacturers(q)]


@router.get("/suggestions/catalogs/{catalog_key}", response_model=list[SuggestionHitResponse])
def suggest_catalog_values(catalog_key: str, q: str, db: Session = Depends(get_db), _=Depends(require_role("READ"))):
    return [
        SuggestionHitResponse(id=str(value.id), value=value.canonical_value, canonical_value=value.canonical_value)
        for value in SuggestionService(db).suggest_catalog_values(catalog_key, q)
    ]


@router.get("/admin/catalogs", response_model=list[SuggestionCatalogResponse])
def list_catalogs(db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    return [
        SuggestionCatalogResponse(id=str(c.id), key=c.key, label=c.label, normalization_mode=c.normalization_mode)
        for c in SuggestionService(db).list_catalogs()
    ]


@router.post("/admin/catalogs", response_model=SuggestionCatalogResponse)
def create_catalog(payload: SuggestionCatalogCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    catalog = SuggestionService(db).create_catalog(payload.key, payload.label, payload.normalization_mode)
    return SuggestionCatalogResponse(
        id=str(catalog.id), key=catalog.key, label=catalog.label, normalization_mode=catalog.normalization_mode
    )


@router.post("/admin/catalogs/{catalog_id}/values", response_model=SuggestionHitResponse)
def add_catalog_value(
    catalog_id: str,
    payload: SuggestionCatalogValueCreate,
    db: Session = Depends(get_db),
    _=Depends(require_role("ADMIN")),
):
    value = SuggestionService(db).add_catalog_value(catalog_id, payload.canonical_value, payload.aliases_json)
    return SuggestionHitResponse(id=str(value.id), value=value.canonical_value, canonical_value=value.canonical_value)


@router.post("/admin/catalog-values/{value_id}/merge", response_model=SuggestionHitResponse)
def merge_catalog_value(
    value_id: str,
    payload: SuggestionCatalogValueCreate,
    db: Session = Depends(get_db),
    _=Depends(require_role("ADMIN")),
):
    value = SuggestionService(db).merge_catalog_value(value_id, payload.canonical_value)
    return SuggestionHitResponse(id=str(value.id), value=value.canonical_value, canonical_value=value.canonical_value)


@router.get("/admin/categories", response_model=list[CategoryResponse])
def list_categories(db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    return [CategoryResponse(id=str(category.id), name=category.name, icon_name=category.icon_name) for category in SuggestionService(db).list_categories()]


@router.post("/admin/categories", response_model=CategoryResponse)
def create_category(payload: CategoryCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    category = SuggestionService(db).create_category(payload.name, payload.icon_name)
    return CategoryResponse(id=str(category.id), name=category.name, icon_name=category.icon_name)


@router.patch("/admin/categories/{category_id}", response_model=CategoryResponse)
def update_category(category_id: str, payload: CategoryUpdate, db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    category = SuggestionService(db).update_category(category_id, payload.name, payload.icon_name)
    return CategoryResponse(id=str(category.id), name=category.name, icon_name=category.icon_name)


@router.get("/admin/item-types", response_model=list[ItemTypeResponse])
def list_item_types(db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    return [ItemTypeResponse(id=str(item_type.id), name=item_type.name, icon_name=item_type.icon_name) for item_type in SuggestionService(db).list_item_types()]


@router.post("/admin/item-types", response_model=ItemTypeResponse)
def create_item_type(payload: ItemTypeCreate, db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    item_type = SuggestionService(db).create_item_type(payload.name, payload.icon_name)
    return ItemTypeResponse(id=str(item_type.id), name=item_type.name, icon_name=item_type.icon_name)


@router.patch("/admin/item-types/{item_type_id}", response_model=ItemTypeResponse)
def update_item_type(item_type_id: str, payload: ItemTypeUpdate, db: Session = Depends(get_db), _=Depends(require_role("ADMIN"))):
    item_type = SuggestionService(db).update_item_type(item_type_id, payload.name, payload.icon_name)
    return ItemTypeResponse(id=str(item_type.id), name=item_type.name, icon_name=item_type.icon_name)
