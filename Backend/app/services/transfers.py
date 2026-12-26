from datetime import datetime, timezone
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.models.transaction import Transaction
from app.schemas.transfers import TransferCreate
from app.services.finance import account_balance, owned_account


def create_transfer(db: Session, user_id: UUID, payload: TransferCreate) -> Transaction:
    if payload.source_account_id == payload.destination_account_id:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Source and destination accounts must be different")

    # Lock both owned accounts in a consistent order so competing transfers cannot
    # spend the same derived source balance concurrently.
    locked_accounts = {
        account_id: owned_account(db, user_id, account_id, for_update=True)
        for account_id in sorted((payload.source_account_id, payload.destination_account_id), key=str)
    }
    source = locked_accounts[payload.source_account_id]
    destination = locked_accounts[payload.destination_account_id]
    if account_balance(db, source.id, user_id) < payload.amount:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Insufficient source account balance")

    transfer = Transaction(
        user_id=user_id,
        account_id=source.id,
        destination_account_id=destination.id,
        loan_id=None,
        transaction_type="TRANSFER",
        amount=payload.amount,
        note=payload.note,
        client_transaction_id=payload.client_transaction_id,
        transaction_date=payload.transaction_date or datetime.now(timezone.utc),
    )
    db.add(transfer)
    try:
        db.flush()
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Duplicate client_transaction_id for this user") from exc
    return transfer
