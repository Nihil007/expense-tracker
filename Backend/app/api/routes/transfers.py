from fastapi import APIRouter, status

from app.api.deps import CurrentUser, DbSession
from app.schemas.transfers import TransferCreate, TransferRead
from app.services.transfers import create_transfer

router = APIRouter(tags=["transfers"])


@router.post("/transfers", response_model=TransferRead, status_code=status.HTTP_201_CREATED)
def transfer_money(payload: TransferCreate, db: DbSession, user: CurrentUser) -> TransferRead:
    transfer = create_transfer(db, user.id, payload)
    db.commit()
    db.refresh(transfer)
    return TransferRead(
        id=transfer.id,
        source_account_id=transfer.account_id,
        destination_account_id=transfer.destination_account_id,
        amount=transfer.amount,
        note=transfer.note,
        client_transaction_id=transfer.client_transaction_id,
        transaction_date=transfer.transaction_date,
    )
