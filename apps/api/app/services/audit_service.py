from __future__ import annotations

from sqlalchemy.orm import Session

from app.models.audit import AuditLog


class AuditService:
    def __init__(self, db: Session) -> None:
        self.db = db

    def log_event(
        self,
        *,
        entity_type: str,
        entity_id: str,
        action: str,
        actor_user_id: str | None,
        title: str,
        description: str | None = None,
        changes: list[dict] | None = None,
        meta: dict | None = None,
    ) -> AuditLog:
        audit_log = AuditLog(
            actor_user_id=actor_user_id,
            entity_type=entity_type,
            entity_id=entity_id,
            action=action,
            payload_json={
                "title": title,
                "description": description,
                "changes": changes or [],
                "meta": meta,
            },
        )
        self.db.add(audit_log)
        return audit_log
