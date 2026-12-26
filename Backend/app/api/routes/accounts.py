from uuid import UUID

from fastapi import APIRouter, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession
from app.models.account import Account
from app.models.transaction import Transaction
from app.schemas.accounts import AccountBalanceRead, AccountCreate, AccountDeleteResult, AccountList, AccountPatch
from app.schemas.common import AccountRead
from app.services.finance import account_balance

router = APIRouter(prefix="/accounts", tags=["accounts"])


@router.get("", response_model=AccountList)
def list_accounts(db: DbSession, user: CurrentUser) -> AccountList:
    rows = list(db.scalars(select(Account).where(Account.user_id == user.id).order_by(Account.created_at, Account.account_name)))
    return AccountList(items=[
        AccountBalanceRead(**AccountRead.model_validate(row).model_dump(), balance=account_balance(db, row.id, user.id))
        for row in rows
    ])


@router.post("", response_model=AccountRead, status_code=status.HTTP_201_CREATED)
def create_account(payload: AccountCreate, db: DbSession, user: CurrentUser) -> AccountRead:
    account_name = payload.account_name.strip()
    if not account_name:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Account name cannot be blank")
    account = Account(user_id=user.id, account_name=account_name, account_type="BANK")
    db.add(account)
    try:
        db.commit()
        db.refresh(account)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A bank account with this name already exists") from exc
    return AccountRead.model_validate(account)


@router.get("/{account_id}", response_model=AccountRead)
def get_account(account_id: UUID, db: DbSession, user: CurrentUser) -> AccountRead:
    account = db.scalar(select(Account).where(Account.id == account_id, Account.user_id == user.id))
    if account is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    return AccountRead.model_validate(account)


@router.patch("/{account_id}", response_model=AccountRead)
def patch_account(account_id: UUID, payload: AccountPatch, db: DbSession, user: CurrentUser) -> AccountRead:
    account = db.scalar(select(Account).where(Account.id == account_id, Account.user_id == user.id))
    if account is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="No account changes provided")
    if "account_name" in changes and changes["account_name"] is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Account name cannot be null")
    if "is_active" in changes and changes["is_active"] is None:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="is_active cannot be null")
    if account.account_type == "CASH" and ("account_name" in changes or changes.get("is_active") is False):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The default Cash account cannot be renamed or deactivated")
    if "account_name" in changes:
        changes["account_name"] = changes["account_name"].strip()
        if not changes["account_name"]:
            raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Account name cannot be blank")
    for field, value in changes.items():
        setattr(account, field, value)
    try:
        db.commit()
        db.refresh(account)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A bank account with this name already exists") from exc
    return AccountRead.model_validate(account)


@router.delete("/{account_id}", response_model=AccountDeleteResult)
def delete_account(account_id: UUID, db: DbSession, user: CurrentUser) -> AccountDeleteResult:
    account = db.scalar(select(Account).where(Account.id == account_id, Account.user_id == user.id).with_for_update())
    if account is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
    if account.account_type == "CASH":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="The default Cash account cannot be deleted")
    if account_balance(db, account.id, user.id) != 0:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with a non-zero balance cannot be deleted. Transfer or settle its balance first.")

    has_history = db.scalar(
        select(Transaction.id).where(
            Transaction.user_id == user.id,
            or_(Transaction.account_id == account.id, Transaction.destination_account_id == account.id),
        ).limit(1)
    ) is not None
    if has_history:
        if account.is_active:
            account.is_active = False
            db.commit()
        return AccountDeleteResult(
            account_id=account.id,
            deleted=False,
            deactivated=True,
            message="Account archived. Financial history has been preserved.",
        )

    db.delete(account)
    db.commit()
    return AccountDeleteResult(
        account_id=account_id,
        deleted=True,
        deactivated=False,
        message="Account deleted.",
    )
