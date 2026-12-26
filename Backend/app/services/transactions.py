from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import case, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.transaction import Transaction
from app.schemas.transactions import TransactionCreate, TransactionType
from app.services.finance import owned_account


def insert_transaction(db: Session, user_id: UUID, payload: TransactionCreate, transaction_type: str, *, loan_id: UUID | None = None) -> Transaction:
    owned_account(db, user_id, payload.account_id, for_update=True)
    transaction = Transaction(
        user_id=user_id,
        account_id=payload.account_id,
        loan_id=loan_id,
        transaction_type=transaction_type,
        amount=payload.amount,
        note=payload.note,
        client_transaction_id=payload.client_transaction_id,
        transaction_date=payload.transaction_date or datetime.now(timezone.utc),
    )
    db.add(transaction)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Duplicate client_transaction_id for this user") from exc
    return transaction


def filtered_transactions(
    db: Session,
    user_id: UUID,
    *,
    transaction_type: TransactionType | None = None,
    account_id: UUID | None = None,
    search: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
):
    statement = select(Transaction).where(Transaction.user_id == user_id)
    if transaction_type:
        statement = statement.where(Transaction.transaction_type == transaction_type)
    if account_id:
        statement = statement.where(or_(Transaction.account_id == account_id, Transaction.destination_account_id == account_id))
    if search and search.strip():
        statement = statement.where(Transaction.note.ilike(f"%{search.strip()}%"))
    if start_date:
        statement = statement.where(Transaction.transaction_date >= datetime.combine(start_date, time.min, tzinfo=timezone.utc))
    if end_date:
        end_exclusive = end_date + timedelta(days=1)
        statement = statement.where(Transaction.transaction_date < datetime.combine(end_exclusive, time.min, tzinfo=timezone.utc))
    return statement


def paged_transactions(
    db: Session,
    user_id: UUID,
    skip: int,
    limit: int,
    *,
    transaction_type: TransactionType | None = None,
    account_id: UUID | None = None,
    search: str | None = None,
    start_date: date | None = None,
    end_date: date | None = None,
) -> tuple[list[Transaction], int]:
    statement = filtered_transactions(
        db,
        user_id,
        transaction_type=transaction_type,
        account_id=account_id,
        search=search,
        start_date=start_date,
        end_date=end_date,
    )
    total = db.scalar(select(func.count()).select_from(statement.subquery())) or 0
    rows = list(db.scalars(statement.order_by(Transaction.transaction_date.desc(), Transaction.created_at.desc(), Transaction.id.desc()).offset(skip).limit(limit)))
    return rows, total


def transaction_summary(db: Session, user_id: UUID) -> dict[str, int | Decimal]:
    income_types = ("INCOME", "LEND_FROM", "LEND_TO_REPAYMENT")
    expense_types = ("EXPENSE", "LEND_TO", "LEND_FROM_REPAYMENT")
    row = db.execute(
        select(
            func.count(Transaction.id),
            func.coalesce(func.sum(case((Transaction.transaction_type.in_(income_types), Transaction.amount), else_=0)), 0),
            func.coalesce(func.sum(case((Transaction.transaction_type.in_(expense_types), Transaction.amount), else_=0)), 0),
            func.coalesce(func.sum(case((Transaction.transaction_type == "TRANSFER", 1), else_=0)), 0),
        ).where(Transaction.user_id == user_id)
    ).one()
    return {
        "total_transactions": int(row[0]),
        "total_income": row[1],
        "total_expenses": row[2],
        "total_transfers": int(row[3]),
    }
