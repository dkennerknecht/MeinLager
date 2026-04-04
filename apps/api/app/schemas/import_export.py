from pydantic import BaseModel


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
