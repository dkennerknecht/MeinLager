export type InventorySession = {
  id: string;
  name: string;
  status: string;
  scope_type?: string | null;
  scope_ref_id?: string | null;
  rows: Array<{
    id: string;
    item_id: string;
    item_name: string;
    expected_stock?: number | null;
    counted_stock?: number | null;
    delta?: number | null;
    note?: string | null;
    status: string;
  }>;
};

export type InventoryFinalizeResponse = {
  session_id: string;
  status: string;
  generated_movements: number;
};
