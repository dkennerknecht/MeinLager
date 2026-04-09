export type CsvValidationResult = {
  is_valid: boolean;
  issues: Array<{ row: number; field: string; message: string }>;
  summary: Record<string, unknown>;
};

export type ExportRunResponse = {
  id: string;
  type: string;
  status: string;
  stored_file_path?: string | null;
  summary_json?: Record<string, unknown> | null;
};

export type BrotherPtouchLabelScope = "ALL" | "LOCATIONS" | "SHELVES" | "DRAWERS";
