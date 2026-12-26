from datetime import date
from uuid import UUID

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app.api.deps import CurrentUser, DbSession
from app.models.account import Account
from app.models.transaction import Transaction
from app.schemas.common import TransactionRead
from app.schemas.transactions import DashboardRead, TransactionCreate, TransactionList, TransactionSummary, TransactionType
from app.services.finance import ZERO, account_balance
from app.services.transactions import insert_transaction, paged_transactions, transaction_summary

router = APIRouter(tags=["transactions"])


@router.post("/transactions/income", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
def create_income(payload: TransactionCreate, db: DbSession, user: CurrentUser) -> TransactionRead:
    transaction = insert_transaction(db, user.id, payload, "INCOME")
    db.commit()
    db.refresh(transaction)
    return TransactionRead.model_validate(transaction)


@router.post("/transactions/expense", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
def create_expense(payload: TransactionCreate, db: DbSession, user: CurrentUser) -> TransactionRead:
    transaction = insert_transaction(db, user.id, payload, "EXPENSE")
    db.commit()
    db.refresh(transaction)
    return TransactionRead.model_validate(transaction)


@router.get("/transactions", response_model=TransactionList)
def list_transactions(
    db: DbSession,
    user: CurrentUser,
    skip: int = Query(default=0, ge=0),
    limit: int = Query(default=50, ge=1, le=100),
    transaction_type: TransactionType | None = None,
    account_id: UUID | None = None,
    search: str | None = Query(default=None, max_length=200),
    start_date: date | None = None,
    end_date: date | None = None,
) -> TransactionList:
    if start_date and end_date and start_date > end_date:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="start_date must be on or before end_date")
    rows, total = paged_transactions(
        db,
        user.id,
        skip,
        limit,
        transaction_type=transaction_type,
        account_id=account_id,
        search=search,
        start_date=start_date,
        end_date=end_date,
    )
    return TransactionList(items=[TransactionRead.model_validate(row) for row in rows], total=total, skip=skip, limit=limit)


@router.get("/transactions/summary", response_model=TransactionSummary)
def transaction_summary_endpoint(db: DbSession, user: CurrentUser) -> TransactionSummary:
    return TransactionSummary(**transaction_summary(db, user.id))


@router.get("/transactions/{transaction_id}", response_model=TransactionRead)
def get_transaction(transaction_id: UUID, db: DbSession, user: CurrentUser) -> TransactionRead:
    transaction = db.scalar(select(Transaction).where(Transaction.id == transaction_id, Transaction.user_id == user.id))
    if transaction is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Transaction not found")
    return TransactionRead.model_validate(transaction)


@router.get("/dashboard", response_model=DashboardRead)
def dashboard(db: DbSession, user: CurrentUser) -> DashboardRead:
    accounts = list(db.scalars(select(Account).where(Account.user_id == user.id)))
    cash_balance = ZERO
    bank_balance = ZERO
    for account in accounts:
        balance = account_balance(db, account.id, user.id)
        if account.account_type == "CASH":
            cash_balance += balance
        else:
            bank_balance += balance
    recent = list(db.scalars(select(Transaction).where(Transaction.user_id == user.id).order_by(Transaction.transaction_date.desc(), Transaction.created_at.desc()).limit(10)))
    return DashboardRead(cash_balance=cash_balance, bank_balance=bank_balance, total_balance=cash_balance + bank_balance, recent_transactions=[TransactionRead.model_validate(row) for row in recent])
