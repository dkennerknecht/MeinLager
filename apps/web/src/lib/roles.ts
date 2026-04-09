import type { RoleDto, RoleName, SessionDto } from "@meinlager/types";

const roleAliases = {
  READ: "VIEWER",
  WRITE: "EDITOR",
  ADMIN: "ADMINISTRATOR"
} as const;

const roleAllowed: Record<RoleName, RoleName[]> = {
  VIEWER: ["VIEWER", "EDITOR", "ADMINISTRATOR"],
  EDITOR: ["EDITOR", "ADMINISTRATOR"],
  ADMINISTRATOR: ["ADMINISTRATOR"]
};

const rolePrecedence: Record<RoleName, number> = {
  VIEWER: 1,
  EDITOR: 2,
  ADMINISTRATOR: 3
};

const roleLabels: Record<RoleName, string> = {
  VIEWER: "Leser",
  EDITOR: "Mitarbeiter",
  ADMINISTRATOR: "Administrator"
};

type RoleLike = Pick<RoleDto, "name">;

function normalizeRoleName(roleName: string | null | undefined): RoleName | null {
  if (!roleName) {
    return null;
  }
  const normalized = roleAliases[roleName as keyof typeof roleAliases] ?? roleName;
  if (normalized in rolePrecedence) {
    return normalized as RoleName;
  }
  return null;
}

export function getEffectiveRoleName(roles?: RoleLike[] | null): RoleName | null {
  if (!roles?.length) {
    return null;
  }
  return roles.reduce<RoleName | null>((current, role) => {
    const nextRole = normalizeRoleName(role.name);
    if (!nextRole) {
      return current;
    }
    if (!current) {
      return nextRole;
    }
    return rolePrecedence[nextRole] > rolePrecedence[current] ? nextRole : current;
  }, null);
}

export function hasRequiredRole(session: SessionDto | null | undefined, requiredRole: RoleName) {
  const roleNames = (session?.roles?.map((role) => normalizeRoleName(role.name)) ?? []).filter((roleName): roleName is RoleName => Boolean(roleName));
  return roleNames.some((roleName) => roleAllowed[requiredRole].includes(roleName));
}

export function isAdmin(session: SessionDto | null | undefined) {
  return hasRequiredRole(session, "ADMINISTRATOR");
}

export function canCreateItems(session: SessionDto | null | undefined) {
  return hasRequiredRole(session, "EDITOR");
}

export function getRoleLabel(roleName: RoleName | null | undefined) {
  const normalized = normalizeRoleName(roleName);
  if (!normalized) {
    return "Unbekannt";
  }
  return roleLabels[normalized];
}
