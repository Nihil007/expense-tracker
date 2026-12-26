from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import AccountRead


class AccountBalanceRead(AccountRead):
    balance: Decimal


class AccountCreate(BaseModel):
    account_name: str = Field(min_length=1, max_length=100)


class AccountPatch(BaseModel):
    account_name: str | None = Field(default=None, min_length=1, max_length=100)
    is_active: bool | None = None


class AccountList(BaseModel):
    items: list[AccountBalanceRead]


class AccountDeleteResult(BaseModel):
    account_id: UUID
    deleted: bool
    deactivated: bool
    message: str
