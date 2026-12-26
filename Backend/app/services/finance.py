from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.account import Account
from app.models.lending import Loan
from app.models.transaction import Transaction

ZERO = Decimal("0.00")
BALANCE_EFFECT = {
    "INCOME": Decimal("1"),
    "EXPENSE": Decimal("-1"),
    "LEND_TO": Decimal("-1"),
    "LEND_FROM": Decimal("1"),
    "LEND_TO_REPAYMENT": Decimal("1"),
    "LEND_FROM_REPAYMENT": Decimal("-1"),
}


def owned_account(db: Session, user_id: UUID, account_id: UUID, *, require_active: bool = True, for_update: bool = False) -> Account:
    statement = select(Account).where(Account.id == account_id, Account.user_id == user_id)
    if for_update:
        statement = statement.with_for_update()
    account = db.scalar(statement)
    if account is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    if require_active and not account.is_active:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Account is inactive")
    return account


def transaction_balance(rows: list[Transaction], account_id: UUID) -> Decimal:
    total = ZERO
    for row in rows:
        if row.transaction_type == "TRANSFER":
            if row.account_id == account_id:
                total -= row.amount
            elif row.destination_account_id == account_id:
                total += row.amount
        elif row.account_id == account_id:
            total += row.amount * BALANCE_EFFECT[row.transaction_type]
    return total


def account_balance(db: Session, account_id: UUID, user_id: UUID) -> Decimal:
    rows = list(db.scalars(select(Transaction).where(
        Transaction.user_id == user_id,
        or_(Transaction.account_id == account_id, Transaction.destination_account_id == account_id),
    )))
    return transaction_balance(rows, account_id)


def loan_outstanding(db: Session, loan: Loan) -> Decimal:
    repayment_type = f"{loan.direction}_REPAYMENT"
    rows = list(db.scalars(select(Transaction).where(Transaction.loan_id == loan.id, Transaction.user_id == loan.user_id)))
    total = ZERO
    for row in rows:
        if row.transaction_type == loan.direction:
            total += row.amount
        elif row.transaction_type == repayment_type:
            total -= row.amount
    return total


def loan_read(db: Session, loan: Loan):
    from app.schemas.common import LoanRead

    return LoanRead(id=loan.id, person_id=loan.person_id, person_name=loan.person.person_name, direction=loan.direction, outstanding_amount=loan_outstanding(db, loan), created_at=loan.created_at)
