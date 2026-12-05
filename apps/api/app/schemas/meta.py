from pydantic import BaseModel


class CategoryResponse(BaseModel):
    id: str
    name: str
    icon_name: str | None = None


class CategoryCreate(BaseModel):
    name: str
    icon_name: str | None = None


class CategoryUpdate(BaseModel):
    name: str | None = None
    icon_name: str | None = None


class CategoryDeleteResponse(BaseModel):
    ok: bool = True
    affected_items: int = 0


class ItemTypeResponse(BaseModel):
    id: str
    name: str
    icon_name: str | None = None


class ItemTypeCreate(BaseModel):
    name: str
    icon_name: str | None = None


class ItemTypeUpdate(BaseModel):
    name: str | None = None
    icon_name: str | None = None


class ManufacturerSuggestion(BaseModel):
    value: str


class SuggestionCatalogCreate(BaseModel):
    key: str
    label: str
    normalization_mode: str = "CASE_INSENSITIVE"


class SuggestionCatalogValueCreate(BaseModel):
    canonical_value: str
    aliases_json: list[str] | None = None


class SuggestionHitResponse(BaseModel):
    id: str | None = None
    value: str
    canonical_value: str | None = None


class SuggestionCatalogResponse(BaseModel):
    id: str
    key: str
    label: str
    normalization_mode: str
    values: list[SuggestionHitResponse] = []


class MetaResponse(BaseModel):
    categories: list[CategoryResponse]
    item_types: list[ItemTypeResponse]
    units: list[SuggestionHitResponse] = []
