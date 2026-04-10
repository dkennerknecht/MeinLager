export type AiTrainingRunStatus = "PENDING" | "RUNNING" | "SUCCESS" | "FAILED";

export type AiTrainingSample = {
  id: string;
  count: number;
  image_path: string;
  original_name?: string | null;
  mime_type?: string | null;
  file_size_bytes?: number | null;
  created_by_user_id?: string | null;
  created_at: string;
};

export type AiTrainingRun = {
  id: string;
  status: AiTrainingRunStatus;
  started_at?: string | null;
  completed_at?: string | null;
  gate_exact_min: number;
  gate_passed?: boolean | null;
  promoted: boolean;
  active_model_path?: string | null;
  candidate_model_path?: string | null;
  report_path?: string | null;
  summary_json?: Record<string, unknown> | null;
  error_message?: string | null;
  created_by_user_id?: string | null;
  created_at: string;
};

export type UploadAiTrainingSamplesResponse = {
  samples: AiTrainingSample[];
};

export type StartAiTrainingRequest = {
  gate_exact_min?: number;
  image_sizes?: number[];
  k_values?: number[];
};

export type StartAiTrainingResponse = {
  run: AiTrainingRun;
};
