from fastapi import APIRouter, HTTPException, status
from sqlalchemy import func, or_, select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession
from app.core.security import create_access_token, hash_password, verify_password
from app.models.account import Account
from app.models.user import User
from app.schemas.auth import AuthResponse, LoginRequest, RegisterRequest, UserRead

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=AuthResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: DbSession) -> AuthResponse:
    email = str(payload.email).strip().lower()
    duplicate_email = db.scalar(select(User.id).where(func.lower(User.email) == email))
    if duplicate_email is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email address is already registered")
    username = payload.username.strip().lower()
    duplicate_username = db.scalar(select(User.id).where(func.lower(User.username) == username))
    if duplicate_username is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This username is already registered")
    user = User(
        username=username,
        first_name=payload.first_name,
        second_name=payload.second_name,
        email=email,
        phone_number=payload.phone_number,
        password_hash=hash_password(payload.password),
    )
    db.add(user)
    try:
        db.flush()
        cash = Account(user_id=user.id, account_name="Cash", account_type="CASH")
        db.add(cash)
        token = create_access_token(user.id)
        db.commit()
        db.refresh(user)
        db.refresh(cash)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username or email is already registered") from exc
    return AuthResponse(access_token=token, user=UserRead.model_validate(user), default_account=cash)


@router.post("/login", response_model=AuthResponse)
def login(payload: LoginRequest, db: DbSession) -> AuthResponse:
    identifier = payload.identifier.strip().lower()
    user = db.scalar(select(User).where(or_(func.lower(User.username) == identifier, func.lower(User.email) == identifier)))
    if user is None or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid username/email or password", headers={"WWW-Authenticate": "Bearer"})
    cash = db.scalar(select(Account).where(Account.user_id == user.id, Account.account_type == "CASH"))
    return AuthResponse(access_token=create_access_token(user.id, remember_me=payload.remember_me), user=UserRead.model_validate(user), default_account=cash)


@router.get("/me", response_model=UserRead)
def me(user: CurrentUser) -> UserRead:
    return UserRead.model_validate(user)
