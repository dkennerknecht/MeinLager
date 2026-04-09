from __future__ import annotations

from collections.abc import Iterable


ROLE_ALIASES = {"READ": "VIEWER", "WRITE": "EDITOR", "ADMIN": "ADMINISTRATOR"}
ROLE_PRECEDENCE = {"VIEWER": 1, "EDITOR": 2, "ADMINISTRATOR": 3}
ROLE_ALLOWED = {
    "VIEWER": {"VIEWER", "EDITOR", "ADMINISTRATOR"},
    "EDITOR": {"EDITOR", "ADMINISTRATOR"},
    "ADMINISTRATOR": {"ADMINISTRATOR"},
}


def normalize_role_name(role_name: str | None) -> str | None:
    if role_name is None:
        return None
    normalized = role_name.strip().upper()
    return ROLE_ALIASES.get(normalized, normalized)


def get_effective_role_name(role_names: Iterable[str]) -> str | None:
    resolved = [normalized for role_name in role_names if (normalized := normalize_role_name(role_name)) in ROLE_PRECEDENCE]
    if not resolved:
        return None
    return max(resolved, key=lambda role_name: ROLE_PRECEDENCE[role_name])


def has_required_role(role_names: Iterable[str], required_role: str) -> bool:
    normalized_required_role = normalize_role_name(required_role)
    if normalized_required_role not in ROLE_ALLOWED:
        return False
    normalized_roles = {
        normalized_role
        for role_name in role_names
        if (normalized_role := normalize_role_name(role_name)) in ROLE_PRECEDENCE
    }
    return not normalized_roles.isdisjoint(ROLE_ALLOWED[normalized_required_role])
