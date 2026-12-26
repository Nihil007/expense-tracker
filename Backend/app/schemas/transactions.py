from datetime import datetime
from decimal import Decimal
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, Field

from app.schemas.common import TransactionRead

TransactionType = Literal[
    "INCOME",
    "EXPENSE",
    "TRANSFER",
    "LEND_TO",
    "LEND_FROM",
    "LEND_TO_REPAYMENT",
    "LEND_FROM_REPAYMENT",
]


class TransactionCreate(BaseModel):
    account_id: UUID
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    note: str | None = Field(default=None, max_length=1000)
    client_transaction_id: UUID
    transaction_date: datetime | None = None


class TransactionList(BaseModel):
    items: list[TransactionRead]
    total: int
    skip: int
    limit: int


class TransactionSummary(BaseModel):
    total_transactions: int
    total_income: Decimal
    total_expenses: Decimal
    total_transfers: int


class DashboardRead(BaseModel):
    cash_balance: Decimal
    bank_balance: Decimal
    total_balance: Decimal
    recent_transactions: list[TransactionRead]
