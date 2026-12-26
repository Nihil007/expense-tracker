from datetime import datetime
from decimal import Decimal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class ORMModel(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class AccountRead(ORMModel):
    id: UUID
    account_name: str
    account_type: str
    is_active: bool
    created_at: datetime


class TransactionRead(ORMModel):
    id: UUID
    account_id: UUID
    destination_account_id: UUID | None
    loan_id: UUID | None
    transaction_type: str
    amount: Decimal
    note: str | None
    client_transaction_id: UUID
    transaction_date: datetime
    created_at: datetime


class LoanRead(BaseModel):
    id: UUID
    person_id: UUID
    person_name: str
    direction: str
    outstanding_amount: Decimal = Field(ge=0)
    created_at: datetime
