from __future__ import annotations

from enum import StrEnum
from typing import Optional

from sqlalchemy import JSON, Boolean, Enum, ForeignKey, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.models.base import ModelBase, TimestampMixin


class CatalogNormalizationMode(StrEnum):
    CASE_INSENSITIVE = "CASE_INSENSITIVE"
    EXACT = "EXACT"
    SLUG = "SLUG"


class SuggestionCatalog(ModelBase, TimestampMixin):
    __tablename__ = "suggestion_catalogs"

    key: Mapped[str] = mapped_column(String(120), unique=True, index=True)
    label: Mapped[str] = mapped_column(String(120))
    normalization_mode: Mapped[CatalogNormalizationMode] = mapped_column(
        Enum(CatalogNormalizationMode, name="catalog_normalization_mode"),
        default=CatalogNormalizationMode.CASE_INSENSITIVE,
    )


class SuggestionCatalogValue(ModelBase, TimestampMixin):
    __tablename__ = "suggestion_catalog_values"
    __table_args__ = (UniqueConstraint("catalog_id", "normalized_value", name="uq_catalog_normalized_value"),)

    catalog_id: Mapped[str] = mapped_column(ForeignKey("suggestion_catalogs.id", ondelete="CASCADE"))
    canonical_value: Mapped[str] = mapped_column(String(255))
    normalized_value: Mapped[str] = mapped_column(String(255))
    aliases_json: Mapped[Optional[list]] = mapped_column(JSON, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class ImportRunType(StrEnum):
    CSV_ITEMS_IMPORT = "CSV_ITEMS_IMPORT"
    CSV_STOCK_IMPORT = "CSV_STOCK_IMPORT"
    CSV_STORAGE_IMPORT = "CSV_STORAGE_IMPORT"


class ImportRunStatus(StrEnum):
    UPLOADED = "UPLOADED"
    PARSED = "PARSED"
    VALIDATED = "VALIDATED"
    APPLIED = "APPLIED"
    FAILED = "FAILED"


class ExportRunType(StrEnum):
    CSV_ITEMS_EXPORT = "CSV_ITEMS_EXPORT"
    CSV_INVENTORY_EXPORT = "CSV_INVENTORY_EXPORT"
    CSV_LABEL_EXPORT = "CSV_LABEL_EXPORT"


class ExportRunStatus(StrEnum):
    CREATED = "CREATED"
    READY = "READY"
    FAILED = "FAILED"


class ImportRun(ModelBase, TimestampMixin):
    __tablename__ = "import_runs"

    type: Mapped[ImportRunType] = mapped_column(Enum(ImportRunType, name="import_run_type"))
    status: Mapped[ImportRunStatus] = mapped_column(Enum(ImportRunStatus, name="import_run_status"))
    original_file_name: Mapped[str] = mapped_column(String(255))
    stored_file_path: Mapped[str] = mapped_column(String(512))
    summary_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)


class ExportRun(ModelBase, TimestampMixin):
    __tablename__ = "export_runs"

    type: Mapped[ExportRunType] = mapped_column(Enum(ExportRunType, name="export_run_type"))
    status: Mapped[ExportRunStatus] = mapped_column(Enum(ExportRunStatus, name="export_run_status"))
    stored_file_path: Mapped[Optional[str]] = mapped_column(String(512), nullable=True)
    summary_json: Mapped[Optional[dict]] = mapped_column(JSON, nullable=True)
    created_by_user_id: Mapped[Optional[str]] = mapped_column(ForeignKey("users.id"), nullable=True)
