from hashlib import sha1
from time import time
from typing import Any
from uuid import UUID, uuid4

import httpx
from fastapi import HTTPException, status

from app.core.config import settings

UPLOAD_TIMEOUT_SECONDS = 30.0


def _credentials() -> tuple[str, str, str]:
    if not settings.cloudinary_cloud_name or not settings.cloudinary_api_key or settings.cloudinary_api_secret is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Profile image storage is not configured.",
        )
    return settings.cloudinary_cloud_name, settings.cloudinary_api_key, settings.cloudinary_api_secret.get_secret_value()


def _signature(parameters: dict[str, str], api_secret: str) -> str:
    serialized = "&".join(f"{key}={parameters[key]}" for key in sorted(parameters))
    return sha1(f"{serialized}{api_secret}".encode("utf-8")).hexdigest()


def upload_profile_image(user_id: UUID, image: bytes, filename: str, content_type: str) -> tuple[str, str]:
    cloud_name, api_key, api_secret = _credentials()
    timestamp = str(int(time()))
    folder = f"expense-tracker/users/{user_id}"
    requested_public_id = f"profile-{uuid4().hex}"
    signed = {"folder": folder, "public_id": requested_public_id, "timestamp": timestamp}
    data: dict[str, str] = {
        **signed,
        "api_key": api_key,
        "signature": _signature(signed, api_secret),
    }
    try:
        response = httpx.post(
            f"https://api.cloudinary.com/v1_1/{cloud_name}/image/upload",
            data=data,
            files={"file": (filename, image, content_type)},
            timeout=UPLOAD_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        result: Any = response.json()
        secure_url = result.get("secure_url") if isinstance(result, dict) else None
        public_id = result.get("public_id") if isinstance(result, dict) else None
        if not isinstance(secure_url, str) or not secure_url.startswith("https://") or not isinstance(public_id, str):
            raise ValueError("Cloudinary did not return a secure image reference")
        return secure_url, public_id
    except (httpx.HTTPError, ValueError, TypeError) as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="The profile image could not be stored. Please try again.",
        ) from exc


def delete_profile_image(public_id: str) -> None:
    cloud_name, api_key, api_secret = _credentials()
    signed = {"public_id": public_id, "timestamp": str(int(time()))}
    data = {**signed, "api_key": api_key, "signature": _signature(signed, api_secret)}
    try:
        response = httpx.post(
            f"https://api.cloudinary.com/v1_1/{cloud_name}/image/destroy",
            data=data,
            timeout=UPLOAD_TIMEOUT_SECONDS,
        )
        response.raise_for_status()
        result: Any = response.json()
        if not isinstance(result, dict) or result.get("result") not in {"ok", "not found"}:
            raise ValueError("Cloudinary did not confirm image deletion")
    except (httpx.HTTPError, ValueError, TypeError) as exc:
        raise RuntimeError("Cloudinary image cleanup did not complete") from exc
