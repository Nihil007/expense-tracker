from pathlib import Path
import logging
import shutil

from fastapi import APIRouter, File, HTTPException, Response, UploadFile, status
from starlette.concurrency import run_in_threadpool
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.api.deps import CurrentUser, DbSession
from app.core.config import settings
from app.core.security import hash_password, verify_password
from app.services.cloudinary_storage import delete_profile_image, upload_profile_image
from app.models.account import Account
from app.models.lending import LendingPerson, Loan
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.profile import (
    AccountDeletionRequest,
    AvatarPresetList,
    AvatarPresetRead,
    AvatarPresetSelect,
    PasswordChange,
    UserProfileRead,
    UserProfileUpdate,
    UserThemeUpdate,
)

router = APIRouter(prefix="/profile", tags=["profile"])
logger = logging.getLogger(__name__)

MAX_AVATAR_SIZE = 5 * 1024 * 1024
PRESET_AVATARS = (
    ("preset:leaf", "Leaf"),
    ("preset:wave", "Wave"),
    ("preset:orbit", "Orbit"),
    ("preset:mountain", "Mountain"),
    ("preset:sun", "Sun"),
    ("preset:compass", "Compass"),
)
ALLOWED_IMAGE_TYPES = {
    ".jpg": {"image/jpeg", "image/pjpeg"},
    ".jpeg": {"image/jpeg", "image/pjpeg"},
    ".png": {"image/png"},
    ".webp": {"image/webp"},
}


def _profile(user: User) -> UserProfileRead:
    return UserProfileRead.model_validate(user)


def _avatar_file(user_id: object, reference: str | None) -> Path | None:
    prefix = f"/uploads/{user_id}/"
    if not reference or not reference.startswith(prefix):
        return None
    root = (settings.uploads_dir / str(user_id)).resolve()
    candidate = (root / Path(reference).name).resolve()
    if root not in candidate.parents:
        return None
    return candidate


def _remove_avatar(user_id: object, reference: str | None, public_id: str | None = None) -> None:
    if public_id:
        try:
            delete_profile_image(public_id)
        except Exception:
            logger.exception("Could not remove a replaced profile image from Cloudinary")
    path = _avatar_file(user_id, reference)
    if path is not None:
        path.unlink(missing_ok=True)


def _remove_user_uploads(user_id: object) -> None:
    root = settings.uploads_dir.resolve()
    user_dir = (root / str(user_id)).resolve()
    if root not in user_dir.parents:
        return
    shutil.rmtree(user_dir, ignore_errors=True)


def _valid_image_signature(extension: str, header: bytes) -> bool:
    if extension in {".jpg", ".jpeg"}:
        return header.startswith(b"\xff\xd8\xff")
    if extension == ".png":
        return header.startswith(b"\x89PNG\r\n\x1a\n")
    if extension == ".webp":
        return len(header) >= 12 and header.startswith(b"RIFF") and header[8:12] == b"WEBP"
    return False


@router.get("", response_model=UserProfileRead)
def get_profile(user: CurrentUser) -> UserProfileRead:
    return _profile(user)


@router.patch("", response_model=UserProfileRead)
def update_profile(payload: UserProfileUpdate, db: DbSession, user: CurrentUser) -> UserProfileRead:
    if payload.first_name is not None:
        user.first_name = payload.first_name
    if payload.second_name is not None:
        user.second_name = payload.second_name
    if payload.email is not None:
        email = str(payload.email).strip().lower()
        duplicate = db.scalar(select(User.id).where(func.lower(User.email) == email, User.id != user.id))
        if duplicate is not None:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email address already exists")
        user.email = email
    if payload.phone_number is not None:
        user.phone_number = payload.phone_number
    try:
        db.commit()
        db.refresh(user)
    except IntegrityError as exc:
        db.rollback()
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="An account with this email address already exists") from exc
    return _profile(user)


@router.patch("/theme", response_model=UserProfileRead)
def update_theme(payload: UserThemeUpdate, db: DbSession, user: CurrentUser) -> UserProfileRead:
    user.theme_preference = payload.theme_preference
    db.commit()
    db.refresh(user)
    return _profile(user)


@router.get("/avatars", response_model=AvatarPresetList)
def list_avatar_presets(user: CurrentUser) -> AvatarPresetList:
    return AvatarPresetList(items=[AvatarPresetRead(id=avatar_id, label=label) for avatar_id, label in PRESET_AVATARS])


@router.put("/avatar/preset", response_model=UserProfileRead)
def select_avatar_preset(payload: AvatarPresetSelect, db: DbSession, user: CurrentUser) -> UserProfileRead:
    allowed = {avatar_id for avatar_id, _ in PRESET_AVATARS}
    if payload.avatar_reference not in allowed:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Choose one of the available preset avatars")
    previous = user.avatar_reference
    previous_public_id = user.avatar_public_id
    user.avatar_reference = payload.avatar_reference
    user.avatar_public_id = None
    db.commit()
    db.refresh(user)
    _remove_avatar(user.id, previous, previous_public_id)
    return _profile(user)


@router.post("/avatar/upload", response_model=UserProfileRead)
async def upload_avatar(db: DbSession, user: CurrentUser, file: UploadFile = File(...)) -> UserProfileRead:
    extension = Path(file.filename or "").suffix.lower()
    allowed_types = ALLOWED_IMAGE_TYPES.get(extension)
    if allowed_types is None or (file.content_type and file.content_type.lower() not in allowed_types):
        raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="Upload a JPG, JPEG, PNG, or WEBP image")

    header = bytearray()
    content = bytearray()
    total_size = 0
    try:
        while chunk := await file.read(64 * 1024):
            total_size += len(chunk)
            if total_size > MAX_AVATAR_SIZE:
                raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Profile images must be 5 MB or smaller")
            if len(header) < 12:
                header.extend(chunk[: 12 - len(header)])
            content.extend(chunk)
        if total_size == 0 or not _valid_image_signature(extension, bytes(header)):
            raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="The file does not match its supported image type")

        content_type = {
            ".jpg": "image/jpeg",
            ".jpeg": "image/jpeg",
            ".png": "image/png",
            ".webp": "image/webp",
        }[extension]
        secure_url, public_id = await run_in_threadpool(upload_profile_image, user.id, bytes(content), file.filename or f"profile{extension}", content_type)
        previous = user.avatar_reference
        previous_public_id = user.avatar_public_id
        user.avatar_reference = secure_url
        user.avatar_public_id = public_id
        try:
            db.commit()
            db.refresh(user)
        except Exception:
            db.rollback()
            try:
                await run_in_threadpool(delete_profile_image, public_id)
            except Exception:
                logger.exception("Could not remove an uncommitted profile image from Cloudinary")
            raise
        _remove_avatar(user.id, previous, previous_public_id)
        return _profile(user)
    finally:
        await file.close()


@router.delete("/avatar", response_model=UserProfileRead)
def remove_avatar(db: DbSession, user: CurrentUser) -> UserProfileRead:
    previous = user.avatar_reference
    previous_public_id = user.avatar_public_id
    user.avatar_reference = None
    user.avatar_public_id = None
    db.commit()
    db.refresh(user)
    _remove_avatar(user.id, previous, previous_public_id)
    return _profile(user)


@router.post("/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(payload: PasswordChange, db: DbSession, user: CurrentUser) -> None:
    if not verify_password(payload.current_password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")
    if payload.new_password != payload.confirm_password:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="New password and confirmation do not match")
    user.password_hash = hash_password(payload.new_password)
    db.commit()


@router.delete("/account", status_code=status.HTTP_204_NO_CONTENT)
def delete_user_account(payload: AccountDeletionRequest, db: DbSession, user: CurrentUser) -> Response:
    if not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect")

    user_id = user.id
    avatar_reference = user.avatar_reference
    avatar_public_id = user.avatar_public_id
    db.execute(delete(Transaction).where(Transaction.user_id == user_id))
    db.execute(delete(Loan).where(Loan.user_id == user_id))
    db.execute(delete(Account).where(Account.user_id == user_id))
    db.execute(delete(LendingPerson).where(LendingPerson.user_id == user_id))
    db.execute(delete(User).where(User.id == user_id))
    db.commit()
    _remove_avatar(user_id, avatar_reference, avatar_public_id)
    _remove_user_uploads(user_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
