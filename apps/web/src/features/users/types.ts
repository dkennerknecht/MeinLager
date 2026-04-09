import type { AdminUserDto, RoleName } from "@meinlager/types";

export type AdminUser = AdminUserDto;

export type AdminUserCreatePayload = {
  email: string;
  password: string;
  role_name: RoleName;
  must_change_password?: boolean;
  is_active?: boolean;
};

export type AdminUserUpdatePayload = {
  email?: string;
  role_name?: RoleName;
};

export type AdminUserPasswordResetPayload = {
  new_password: string;
  must_change_password?: boolean;
};
