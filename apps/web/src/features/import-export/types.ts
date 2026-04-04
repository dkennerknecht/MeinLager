export type CsvValidationResult = {
  is_valid: boolean;
  issues: Array<{ row: number; field: string; message: string }>;
  summary: Record<string, unknown>;
};
