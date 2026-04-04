from pydantic import BaseModel


class CustomFieldCreate(BaseModel):
    key: str
    label: str
    data_type: str
    scope_type: str
    required: bool = False
    is_catalog_backed: bool = False
    suggestion_catalog_id: str | None = None


class CustomFieldUpdate(BaseModel):
    label: str | None = None
    required: bool | None = None
    is_catalog_backed: bool | None = None
    suggestion_catalog_id: str | None = None


class CustomFieldResponse(BaseModel):
    id: str
    key: str
    label: str
    data_type: str
    scope_type: str
    required: bool
    is_catalog_backed: bool


class ItemCustomFieldValueUpsert(BaseModel):
    value_text: str | None = None
