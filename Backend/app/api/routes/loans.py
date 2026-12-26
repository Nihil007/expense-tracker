from uuid import UUID

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import joinedload

from app.api.deps import CurrentUser, DbSession
from app.models.lending import LendingPerson, Loan
from app.models.transaction import Transaction
from app.schemas.common import LoanRead, TransactionRead
from app.schemas.loans import LoanCreate, LoanHistory, LoanList, LoanMore, LoanRepayment
from app.schemas.transactions import TransactionCreate
from app.services.finance import loan_outstanding, loan_read, owned_account
from app.services.transactions import insert_transaction

router = APIRouter(prefix="/loans", tags=["loans"])


def owned_loan(db: DbSession, user_id: UUID, loan_id: UUID, *, lock: bool = False) -> Loan:
    statement = select(Loan).where(Loan.id == loan_id, Loan.user_id == user_id)
    if lock:
        statement = statement.with_for_update()
    else:
        statement = statement.options(joinedload(Loan.person))
    loan = db.scalar(statement)
    if loan is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Loan not found")
    return loan


@router.post("", response_model=LoanRead, status_code=status.HTTP_201_CREATED)
def create_loan(payload: LoanCreate, db: DbSession, user: CurrentUser) -> LoanRead:
    account = owned_account(db, user.id, payload.account_id)
    if account.account_type not in {"CASH", "BANK"}:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported account type")
    person_name = payload.person_name.strip()
    if not person_name:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Person name cannot be blank")
    person = db.scalar(select(LendingPerson).where(LendingPerson.user_id == user.id, func.lower(LendingPerson.person_name) == person_name.lower()))
    if person is None:
        person = LendingPerson(user_id=user.id, person_name=person_name)
        db.add(person)
        db.flush()
    loan = db.scalar(select(Loan).where(Loan.user_id == user.id, Loan.person_id == person.id, Loan.direction == payload.direction))
    if loan is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This person and lending direction already exist; use /more")
    loan = Loan(user_id=user.id, person_id=person.id, direction=payload.direction)
    db.add(loan)
    db.flush()
    transaction_payload = TransactionCreate(account_id=payload.account_id, amount=payload.amount, note=payload.note, client_transaction_id=payload.client_transaction_id, transaction_date=payload.transaction_date)
    insert_transaction(db, user.id, transaction_payload, payload.direction, loan_id=loan.id)
    try:
        db.commit()
        db.refresh(loan)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Lending relationship or transaction already exists") from exc
    return loan_read(db, loan)


@router.get("", response_model=LoanList)
def list_loans(db: DbSession, user: CurrentUser) -> LoanList:
    rows = list(db.scalars(select(Loan).options(joinedload(Loan.person)).where(Loan.user_id == user.id).order_by(Loan.created_at.desc())))
    return LoanList(items=[loan_read(db, loan) for loan in rows])


@router.get("/{loan_id}", response_model=LoanRead)
def get_loan(loan_id: UUID, db: DbSession, user: CurrentUser) -> LoanRead:
    return loan_read(db, owned_loan(db, user.id, loan_id))


@router.delete("/{loan_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_settled_loan(loan_id: UUID, db: DbSession, user: CurrentUser) -> None:
    loan = owned_loan(db, user.id, loan_id, lock=True)
    if loan_outstanding(db, loan) > 0:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A lending relationship can only be deleted after its outstanding balance is fully settled")

    person_id = loan.person_id
    db.execute(delete(Transaction).where(Transaction.user_id == user.id, Transaction.loan_id == loan.id))
    db.execute(delete(Loan).where(Loan.id == loan.id, Loan.user_id == user.id))
    another_loan_exists = db.scalar(select(Loan.id).where(Loan.user_id == user.id, Loan.person_id == person_id).limit(1)) is not None
    if not another_loan_exists:
        db.execute(delete(LendingPerson).where(LendingPerson.id == person_id, LendingPerson.user_id == user.id))
    db.commit()


@router.post("/{loan_id}/more", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
def add_more(loan_id: UUID, payload: LoanMore, db: DbSession, user: CurrentUser) -> TransactionRead:
    loan = owned_loan(db, user.id, loan_id, lock=True)
    tx_payload = TransactionCreate(account_id=payload.account_id, amount=payload.amount, note=payload.note, client_transaction_id=payload.client_transaction_id, transaction_date=payload.transaction_date)
    transaction = insert_transaction(db, user.id, tx_payload, loan.direction, loan_id=loan.id)
    db.commit()
    db.refresh(transaction)
    return TransactionRead.model_validate(transaction)


@router.post("/{loan_id}/repay", response_model=TransactionRead, status_code=status.HTTP_201_CREATED)
def repay(loan_id: UUID, payload: LoanRepayment, db: DbSession, user: CurrentUser) -> TransactionRead:
    loan = owned_loan(db, user.id, loan_id, lock=True)
    outstanding = loan_outstanding(db, loan)
    if payload.amount > outstanding:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=f"Repayment exceeds outstanding amount of {outstanding}")
    repayment_type = f"{loan.direction}_REPAYMENT"
    tx_payload = TransactionCreate(account_id=payload.account_id, amount=payload.amount, note=payload.note, client_transaction_id=payload.client_transaction_id, transaction_date=payload.transaction_date)
    transaction = insert_transaction(db, user.id, tx_payload, repayment_type, loan_id=loan.id)
    db.commit()
    db.refresh(transaction)
    return TransactionRead.model_validate(transaction)


@router.get("/{loan_id}/history", response_model=LoanHistory)
def loan_history(loan_id: UUID, db: DbSession, user: CurrentUser) -> LoanHistory:
    loan = owned_loan(db, user.id, loan_id)
    rows = list(db.scalars(select(Transaction).where(Transaction.user_id == user.id, Transaction.loan_id == loan.id).order_by(Transaction.transaction_date.desc(), Transaction.created_at.desc())))
    return LoanHistory(items=[TransactionRead.model_validate(row) for row in rows])
