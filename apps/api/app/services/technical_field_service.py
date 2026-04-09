from collections import defaultdict
import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.errors import api_error
from app.models.item import Item
from app.models.technical_fields import Attribute, AttributeDataType, AttributeSet, AttributeSetAssignment, ItemAttributeValue
from app.repositories.technical_field_repository import TechnicalFieldRepository


class TechnicalFieldService:
    def __init__(self, db: Session) -> None:
        self.db = db
        self.repo = TechnicalFieldRepository(db)

    def create_field_set(self, name: str, description: str | None, attributes: list[dict]) -> AttributeSet:
        if any(existing.name == name for existing in self.repo.list_sets()):
            raise api_error(409, "ATTRIBUTE_SET_EXISTS", "Attribute set already exists.")
        field_set = AttributeSet(name=name, description=description)
        self.db.add(field_set)
        self.db.flush()
        for attribute in attributes:
            payload = attribute.copy()
            self._validate_attribute_key(payload["key"])
            payload["data_type"] = AttributeDataType(payload["data_type"])
            self.db.add(Attribute(attribute_set_id=field_set.id, **payload))
        self.db.commit()
        return self.repo.get_set(str(field_set.id))

    def update_field_set(self, set_id: str, name: str | None = None, description: str | None = None) -> AttributeSet:
        field_set = self.repo.get_set(set_id)
        if not field_set:
            raise api_error(404, "ATTRIBUTE_SET_NOT_FOUND", "Attribute set not found.")
        if name is not None:
            field_set.name = name
        if description is not None:
            field_set.description = description
        self.db.commit()
        return self.repo.get_set(set_id)

    def add_attribute(self, set_id: str, payload: dict) -> Attribute:
        field_set = self.repo.get_set(set_id)
        if not field_set:
            raise api_error(404, "ATTRIBUTE_SET_NOT_FOUND", "Attribute set not found.")
        self._validate_attribute_key(payload["key"])
        if any(existing.key == payload["key"] for existing in field_set.attributes):
            raise api_error(409, "ATTRIBUTE_KEY_EXISTS", "Attribute key already exists in this set.")
        values = payload.copy()
        values["data_type"] = AttributeDataType(values["data_type"])
        attribute = Attribute(attribute_set_id=field_set.id, **values)
        self.db.add(attribute)
        self.db.commit()
        self.db.refresh(attribute)
        return attribute

    def update_attribute(self, attribute_id: str, payload: dict) -> Attribute:
        attribute = self.repo.get_attribute(attribute_id)
        if not attribute:
            raise api_error(404, "ATTRIBUTE_NOT_FOUND", "Attribute not found.")
        if payload.get("key") is not None:
            self._validate_attribute_key(payload["key"])
        for key, value in payload.items():
            if value is not None:
                if key == "data_type":
                    value = AttributeDataType(value)
                setattr(attribute, key, value)
        self.db.commit()
        self.db.refresh(attribute)
        return attribute

    def assign_field_set(self, set_id: str, category_id: str | None, item_type_id: str | None, position: int = 0) -> AttributeSetAssignment:
        if not category_id and not item_type_id:
            raise api_error(400, "ATTRIBUTE_ASSIGNMENT_INVALID", "Assignment requires category_id and/or item_type_id.")
        if not self.repo.get_set(set_id):
            raise api_error(404, "ATTRIBUTE_SET_NOT_FOUND", "Attribute set not found.")
        for existing in self.repo.list_assignments():
            if (
                str(existing.attribute_set_id) == set_id
                and str(existing.category_id) == str(category_id)
                and str(existing.item_type_id) == str(item_type_id)
            ):
                raise api_error(409, "ATTRIBUTE_ASSIGNMENT_EXISTS", "Attribute set assignment already exists.")
        assignment = AttributeSetAssignment(
            attribute_set_id=set_id, category_id=category_id, item_type_id=item_type_id, position=position
        )
        self.db.add(assignment)
        self.db.commit()
        self.db.refresh(assignment)
        return assignment

    def resolve_fields_for_item(self, item_id: str) -> tuple[list[Attribute], list[ItemAttributeValue], list[str]]:
        item = self.db.get(Item, item_id)
        if not item:
            raise api_error(404, "ITEM_NOT_FOUND", "Item not found.")
        assignments = sorted(self.repo.list_assignments(), key=lambda a: a.position)
        attribute_ids: list[str] = []
        attributes: list[Attribute] = []
        seen_keys: set[str] = set()
        for assignment in assignments:
            exact_match = (
                (assignment.category_id is None or assignment.category_id == item.category_id)
                and (assignment.item_type_id is None or assignment.item_type_id == item.item_type_id)
            )
            if not exact_match:
                continue
            field_set = self.repo.get_set(str(assignment.attribute_set_id))
            if not field_set:
                continue
            for attribute in sorted(field_set.attributes, key=lambda a: a.position):
                if attribute.key in seen_keys:
                    raise api_error(409, "ATTRIBUTE_KEY_CONFLICT", f"Duplicate attribute key '{attribute.key}' in resolved sets.")
                seen_keys.add(attribute.key)
                attribute_ids.append(str(attribute.id))
                attributes.append(attribute)
        values = self.repo.list_values_for_item(item_id)
        value_map = {str(value.attribute_id): value for value in values}
        missing = [attribute.key for attribute in attributes if attribute.required and str(attribute.id) not in value_map]
        return attributes, values, missing

    def upsert_item_values(self, item_id: str, payloads: list[dict]) -> list[ItemAttributeValue]:
        attributes, existing_values, _ = self.resolve_fields_for_item(item_id)
        allowed_ids = {str(attribute.id): attribute for attribute in attributes}
        existing_map = {str(value.attribute_id): value for value in existing_values}
        for payload in payloads:
            attribute = allowed_ids.get(payload["attribute_id"])
            if not attribute:
                raise api_error(400, "ATTRIBUTE_NOT_ALLOWED", "Attribute is not assigned to the item.")
            allowed_field = {
                AttributeDataType.TEXT: "value_text",
                AttributeDataType.SELECT: "value_text",
                AttributeDataType.NUMBER: "value_number",
                AttributeDataType.BOOLEAN: "value_boolean",
                AttributeDataType.DATE: "value_date",
                AttributeDataType.MULTISELECT: "value_json",
            }[attribute.data_type]
            populated_fields = {
                key
                for key in ["value_text", "value_number", "value_boolean", "value_date", "value_json"]
                if payload.get(key) is not None
            }
            invalid_fields = populated_fields - {allowed_field}
            if invalid_fields:
                raise api_error(400, "ATTRIBUTE_VALUE_INVALID", "Value type does not match attribute data_type.")
            value = existing_map.get(payload["attribute_id"])
            if not value:
                value = ItemAttributeValue(item_id=item_id, attribute_id=payload["attribute_id"])
                self.db.add(value)
            value.value_text = payload.get("value_text")
            value.value_number = payload.get("value_number")
            value.value_boolean = payload.get("value_boolean")
            value.value_date = payload.get("value_date")
            value.value_json = payload.get("value_json")
        self.db.commit()
        return self.repo.list_values_for_item(item_id)

    def create_attribute_from_item_context(self, item_id: str, attribute_set_id: str, payload: dict) -> Attribute:
        item = self.db.get(Item, item_id)
        if not item:
            raise api_error(404, "ITEM_NOT_FOUND", "Item not found.")
        applicable_set_ids = {
            str(assignment.attribute_set_id)
            for assignment in self.db.scalars(select(AttributeSetAssignment)).all()
            if (
                (assignment.category_id is None or assignment.category_id == item.category_id)
                and (assignment.item_type_id is None or assignment.item_type_id == item.item_type_id)
            )
        }
        if attribute_set_id not in applicable_set_ids:
            raise api_error(400, "ATTRIBUTE_SET_NOT_APPLICABLE", "Attribute set is not assigned to this item context.")
        return self.add_attribute(attribute_set_id, payload)

    def _validate_attribute_key(self, key: str) -> None:
        if not re.fullmatch(r"[a-z][a-z0-9_]*", key):
            raise api_error(422, "ATTRIBUTE_KEY_INVALID", "Attribute keys must use English snake_case identifiers.")
