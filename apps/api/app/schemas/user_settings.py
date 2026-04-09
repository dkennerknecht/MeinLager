from pydantic import BaseModel


class UserSettingsResponse(BaseModel):
    theme_mode: str
    theme_plate: str


class UserSettingsUpdate(BaseModel):
    theme_mode: str
    theme_plate: str
