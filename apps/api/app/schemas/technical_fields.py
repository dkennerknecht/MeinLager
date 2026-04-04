from pydantic import BaseModel


class TechnicalFieldCreate(BaseModel):
    key: str
    label: str
    data_type: str
    unit: str | None = None
    required: bool = False
    position: int = 0
    suggestion_catalog_id: str | None = None
    help_text: str | None = None


class TechnicalFieldUpdate(BaseModel):
    key: str | None = None
    label: str | None = None
    data_type: str | None = None
    unit: str | None = None
    required: bool | None = None
    position: int | None = None
    suggestion_catalog_id: str | None = None
    help_text: str | None = None


class TechnicalFieldSetCreate(BaseModel):
    name: str
    description: str | None = None
    attributes: list[TechnicalFieldCreate] = []


class TechnicalFieldAssignmentCreate(BaseModel):
    category_id: str | None = None
    item_type_id: str | None = None
    position: int = 0


class ItemAttributeDefinitionCreate(TechnicalFieldCreate):
    attribute_set_id: str


class TechnicalFieldResponse(BaseModel):
    id: str
    key: str
    label: str
    data_type: str
    unit: str | None = None
    required: bool
    position: int
    help_text: str | None = None
    suggestion_catalog_id: str | None = None


class TechnicalFieldSetResponse(BaseModel):
    id: str
    name: str
    description: str | None = None
    attributes: list[TechnicalFieldResponse]


class TechnicalFieldValueUpsert(BaseModel):
    attribute_id: str
    value_text: str | None = None
    value_number: float | None = None
    value_boolean: bool | None = None
    value_date: str | None = None
    value_json: list[str] | None = None


class TechnicalFieldValueResponse(BaseModel):
    attribute_id: str
    key: str
    label: str
    data_type: str
    required: bool
    value_text: str | None = None
    value_number: float | None = None
    value_boolean: bool | None = None
    value_date: str | None = None
    value_json: list[str] | None = None
    is_missing_required: bool = False
