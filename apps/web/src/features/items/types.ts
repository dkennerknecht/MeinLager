export type ItemMeta = {
  categories: Array<{ id: string; name: string; icon_name?: string | null }>;
  item_types: Array<{ id: string; name: string; icon_name?: string | null }>;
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
};

export type ItemDetail = {
  id: string;
  name: string;
  manufacturer?: string | null;
  description?: string | null;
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
