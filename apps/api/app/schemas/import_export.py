from pydantic import BaseModel
from enum import StrEnum


class BrotherPtouchLabelScope(StrEnum):
    ALL = "ALL"
    LOCATIONS = "LOCATIONS"
    SHELVES = "SHELVES"
    DRAWERS = "DRAWERS"


class CsvValidationIssue(BaseModel):
    row: int
    field: str
    message: str


class CsvValidationResult(BaseModel):
    is_valid: bool
    issues: list[CsvValidationIssue]
    summary: dict


class ImportRunResponse(BaseModel):
    id: str
    type: str
    status: str
    original_file_name: str
    stored_file_path: str
    summary_json: dict | None = None


class ExportRunResponse(BaseModel):
    id: str
    type: str
    status: str
    stored_file_path: str | None = None
    summary_json: dict | None = None


class BrotherPtouchLabelExportRequest(BaseModel):
    web_origin: str
    scope: str
    location_ids: list[str] = []
    shelf_ids: list[str] = []
    drawer_ids: list[str] = []
