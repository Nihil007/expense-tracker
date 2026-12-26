from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import LoanRead, TransactionRead


class LoanCreate(BaseModel):
    person_name: str = Field(min_length=1, max_length=120)
    direction: str = Field(pattern=r"^(LEND_TO|LEND_FROM)$")
    account_id: UUID
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    note: str | None = Field(default=None, max_length=1000)
    client_transaction_id: UUID
    transaction_date: datetime | None = None


class LoanMore(BaseModel):
    account_id: UUID
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    note: str | None = Field(default=None, max_length=1000)
    client_transaction_id: UUID
    transaction_date: datetime | None = None


class LoanRepayment(BaseModel):
    account_id: UUID
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    note: str | None = Field(default=None, max_length=1000)
    client_transaction_id: UUID
    transaction_date: datetime | None = None


class LoanList(BaseModel):
    items: list[LoanRead]


class LoanHistory(BaseModel):
    items: list[TransactionRead]
