from sqlalchemy import select

from app.core.database import SessionLocal
from app.core.security import hash_password, normalize_email
from app.models.category import Category, ItemType
from app.models.custom_fields import CustomField, CustomFieldScopeType
from app.models.import_export import CatalogNormalizationMode, SuggestionCatalog, SuggestionCatalogValue
from app.models.role import Role, UserRole
from app.models.technical_fields import Attribute, AttributeDataType, AttributeSet
from app.models.user import User
def ensure_role(db, name: str) -> Role:
    role = db.scalar(select(Role).where(Role.name == name))
    if not role:
        role = Role(name=name)
        db.add(role)
        db.flush()
    return role


def run() -> None:
    from app.core.config import settings

    db = SessionLocal()
    try:
        roles = {name: ensure_role(db, name) for name in ["ADMINISTRATOR", "EDITOR", "VIEWER"]}

        if settings.admin_email and settings.admin_password:
            email = normalize_email(settings.admin_email)
            user = db.scalar(select(User).where(User.email == email))
            if not user:
                user = User(email=email, password_hash=hash_password(settings.admin_password), is_active=True)
                db.add(user)
                db.flush()
            if not db.scalar(select(UserRole).where(UserRole.user_id == user.id, UserRole.role_id == roles["ADMINISTRATOR"].id)):
                db.add(UserRole(user_id=user.id, role_id=roles["ADMINISTRATOR"].id))

        catalog = db.scalar(select(SuggestionCatalog).where(SuggestionCatalog.key == "manufacturers"))
        if not catalog:
            db.add(
                SuggestionCatalog(
                    key="manufacturers",
                    label="Manufacturers",
                    normalization_mode=CatalogNormalizationMode.CASE_INSENSITIVE,
                )
            )

        units_catalog = db.scalar(select(SuggestionCatalog).where(SuggestionCatalog.key == "units"))
        if not units_catalog:
            units_catalog = SuggestionCatalog(
                key="units",
                label="Units",
                normalization_mode=CatalogNormalizationMode.CASE_INSENSITIVE,
            )
            db.add(units_catalog)
            db.flush()

        for unit_value in ["pcs", "m", "cm", "mm", "kg", "g", "l", "ml", "set", "box"]:
            normalized_value = unit_value.strip().lower()
            existing_unit = db.scalar(
                select(SuggestionCatalogValue).where(
                    SuggestionCatalogValue.catalog_id == units_catalog.id,
                    SuggestionCatalogValue.normalized_value == normalized_value,
                )
            )
            if not existing_unit:
                db.add(
                    SuggestionCatalogValue(
                        catalog_id=units_catalog.id,
                        canonical_value=unit_value,
                        normalized_value=normalized_value,
                        aliases_json=None,
                        is_active=True,
                    )
                )

        default_category = db.scalar(select(Category).where(Category.name == "General"))
        if not default_category:
            db.add(Category(name="General", icon_name="boxes"))

        default_type = db.scalar(select(ItemType).where(ItemType.name == "Standard"))
        if not default_type:
            db.add(ItemType(name="Standard", icon_name="package"))

        custom_fields = [
            ("supplier_article_number", "Supplier Article Number", "RESERVATION"),
            ("reorder_note", "Reorder Note", "INVENTORY_ROW"),
        ]
        for key, label, scope_type in custom_fields:
            if not db.scalar(select(CustomField).where(CustomField.key == key)):
                db.add(
                    CustomField(
                        key=key,
                        label=label,
                        data_type=AttributeDataType.TEXT,
                        scope_type=CustomFieldScopeType(scope_type),
                        required=False,
                        is_catalog_backed=False,
                    )
                )

        attribute_set = db.scalar(select(AttributeSet).where(AttributeSet.name == "electrical_basics"))
        if not attribute_set:
            attribute_set = AttributeSet(name="electrical_basics", description="Basic electrical attributes")
            db.add(attribute_set)
            db.flush()
            for position, key in enumerate(["voltage", "current", "poles"], start=1):
                db.add(
                    Attribute(
                        attribute_set_id=attribute_set.id,
                        key=key,
                        label=key.capitalize(),
                        data_type=AttributeDataType.NUMBER,
                        required=False,
                        position=position,
                    )
                )

        db.commit()
    finally:
        db.close()


if __name__ == "__main__":
    run()
