from __future__ import annotations

from enum import StrEnum

from sqlalchemy import Enum, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import ModelBase, TimestampMixin


class ThemeMode(StrEnum):
    LIGHT = "LIGHT"
    DARK = "DARK"
    SYSTEM = "SYSTEM"


class ThemePlate(StrEnum):
    DEFAULT = "DEFAULT"
    RED = "RED"
    ORANGE = "ORANGE"
    YELLOW = "YELLOW"
    GREEN = "GREEN"
    LILLA = "LILLA"


class UserSettings(ModelBase, TimestampMixin):
    __tablename__ = "user_settings"
    __table_args__ = (UniqueConstraint("user_id", name="uq_user_settings_user_id"),)

    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    theme_mode: Mapped[ThemeMode] = mapped_column(
        Enum(ThemeMode, name="theme_mode_enum"),
        nullable=False,
        default=ThemeMode.SYSTEM,
        server_default=ThemeMode.SYSTEM.value,
    )
    theme_plate: Mapped[ThemePlate] = mapped_column(
        Enum(ThemePlate, name="theme_plate_enum"),
        nullable=False,
        default=ThemePlate.DEFAULT,
        server_default=ThemePlate.DEFAULT.value,
    )

    user = relationship("User", back_populates="settings")
