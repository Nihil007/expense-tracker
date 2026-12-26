from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserProfileRead(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: UUID
    username: str
    first_name: str | None
    second_name: str | None
    email: EmailStr
    phone_number: str | None
    avatar_reference: str | None
    theme_preference: Literal["light", "dark", "system"]
    created_at: datetime


class UserProfileUpdate(BaseModel):
    first_name: str | None = Field(default=None, min_length=1, max_length=120)
    second_name: str | None = Field(default=None, min_length=1, max_length=120)
    email: EmailStr | None = None
    phone_number: str | None = None

    @field_validator("first_name", "second_name", "phone_number", mode="before")
    @classmethod
    def trim_required_text(cls, value: object) -> object:
        if not isinstance(value, str):
            return value
        trimmed = value.strip()
        if not trimmed:
            raise ValueError("This field is required")
        return trimmed


class UserThemeUpdate(BaseModel):
    theme_preference: Literal["light", "dark", "system"]


class PasswordChange(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)
    confirm_password: str = Field(min_length=8, max_length=128)


class AccountDeletionRequest(BaseModel):
    password: str = Field(min_length=1, max_length=128)


class AvatarPresetSelect(BaseModel):
    avatar_reference: str = Field(min_length=1, max_length=80)


class AvatarPresetRead(BaseModel):
    id: str
    label: str


class AvatarPresetList(BaseModel):
    items: list[AvatarPresetRead]
