export type AiCountRun = {
  id: string;
  status: string;
  result_count?: number | null;
  confidence?: number | null;
  provider?: string | null;
  model_version?: string | null;
  trained_at?: string | null;
  meta?: Record<string, unknown> | null;
  can_apply: boolean;
};
