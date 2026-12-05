import type { ApiSchema, SessionDto, UserDto, RoleDto } from "@meinlager/types";

export type SessionUser = UserDto;
export type SessionRole = RoleDto;
export type SessionState = SessionDto;

export type LoginPayload = ApiSchema<"LoginRequest">;
