export type RoleName = "ADMIN" | "WRITE" | "READ";

export type UserDto = {
  id: string;
  email: string;
  is_active: boolean;
};

export type CategoryDto = {
  id: string;
  name: string;
  icon_name?: string | null;
};

export type ItemTypeDto = {
  id: string;
  name: string;
  icon_name?: string | null;
};

export type StockStats = {
  current_stock: number;
  reserved_stock: number;
  available_stock: number;
};

export type ItemListItemDto = StockStats & {
  id: string;
  name: string;
  manufacturer?: string | null;
  description?: string | null;
  unit: string;
  minimum_stock?: number | null;
  category?: CategoryDto | null;
  item_type?: ItemTypeDto | null;
};

export type SuggestionHitDto = {
  id?: string;
  value: string;
  canonical_value?: string;
};

export type ApiError = {
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
};
