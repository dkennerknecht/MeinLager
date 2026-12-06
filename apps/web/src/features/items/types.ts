import type { ApiSchema } from "@meinlager/types";

export type ItemMeta = {
  categories: Array<{ id: string; name: string; icon_name?: string | null }>;
  item_types: Array<{ id: string; name: string; icon_name?: string | null }>;
  units: Array<{ id?: string; value: string; canonical_value?: string }>;
};

export type ItemAttributeValue = {
  attribute_id: string;
  key: string;
  label: string;
  data_type: string;
  required: boolean;
  value_text?: string | null;
  value_number?: number | null;
  value_boolean?: boolean | null;
  value_date?: string | null;
  value_json?: string[] | null;
  is_missing_required?: boolean;
};

export type ItemReservation = {
  id: string;
  item_id: string;
  quantity: number;
  target_type?: string | null;
  target_label: string;
  note?: string | null;
  status: string;
};

export type ItemImage = {
  id: string;
  original_name: string;
  mime_type?: string;
  relative_path: string;
  display_url?: string | null;
  position?: number;
};

export type ItemHistoryChange = {
  field: string;
  label: string;
  before?: string | null;
  after?: string | null;
};

export type ItemHistoryEntry = {
  id: string;
  entry_type: string;
  occurred_at: string;
  actor_user_id?: string | null;
  actor_label?: string | null;
  title: string;
  description?: string | null;
  changes?: ItemHistoryChange[];
  meta?: Record<string, unknown> | null;
};

export type ItemAiCountApplyResult = {
  run_id: string;
  item_id: string;
  target_stock: number;
  previous_stock: number;
  delta: number;
  applied: boolean;
  movement_id?: string | null;
  movement_type?: string | null;
  reason?: string | null;
  message?: string | null;
};

export type ItemDetail = {
  id: string;
  name: string;
  status: string;
  manufacturer?: string | null;
  article_number?: string | null;
  description?: string | null;
  title_image_url?: string | null;
  unit: string;
  minimum_stock?: number | null;
  category_id?: string | null;
  item_type_id?: string | null;
  current_stock: number;
  reserved_stock: number;
  available_stock: number;
  storage?: {
    location?: { id: string; code?: string | null; name?: string | null } | null;
    shelf?: { id: string; code: string; label?: string | null } | null;
    drawer?: { id: string; code: string; label?: string | null } | null;
    bin?: { id: string; code: string; label?: string | null } | null;
  } | null;
  reservations?: ItemReservation[];
  attribute_values?: ItemAttributeValue[];
  missing_required_attributes?: string[];
  images?: ItemImage[];
};

export type ItemQuickFilter = "low-stock" | "missing-attributes" | "reserved" | "incoming";

export type ItemListParams = {
  q?: string;
  category_id?: string;
  manufacturer?: string;
  limit?: number;
  offset?: number;
};

export type ItemPage = ApiSchema<"ItemPage">;
export type ItemDashboardSummary = ApiSchema<"ItemDashboardSummary">;
