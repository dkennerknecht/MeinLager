import type { components } from "./generated-api";

type Schemas = components["schemas"];
export type ApiSchema<Name extends keyof Schemas> = Schemas[Name];

export type RoleName = "ADMINISTRATOR" | "EDITOR" | "VIEWER";
export type ThemeMode = "LIGHT" | "DARK" | "SYSTEM";
export type ThemePlate = "DEFAULT" | "RED" | "ORANGE" | "YELLOW" | "GREEN" | "LILLA";

export type UserDto = Schemas["UserResponse"];

export type RoleDto = Omit<Schemas["RoleResponse"], "name"> & { name: RoleName };

export type SessionDto = Omit<Schemas["SessionResponse"], "roles"> & { roles: RoleDto[] };

export type UserSettingsDto = {
  theme_mode: ThemeMode;
  theme_plate: ThemePlate;
};

export type UserProfileDto = {
  id: string;
  email: string;
  is_active: boolean;
  must_change_password: boolean;
  avatar_url?: string | null;
};

export type AdminUserDto = {
  id: string;
  email: string;
  is_active: boolean;
  must_change_password: boolean;
  role_name?: RoleName | null;
  created_at: string;
  updated_at: string;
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
