from itertools import count
from uuid import uuid4

import pytest
from fastapi.testclient import TestClient

from app.api.routes import profile as profile_routes
from tests.conftest import register


@pytest.fixture()
def cloudinary_mock(monkeypatch: pytest.MonkeyPatch) -> dict[str, list[str]]:
    uploaded: list[str] = []
    deleted: list[str] = []
    sequence = count(1)

    def upload(user_id, image: bytes, filename: str, content_type: str) -> tuple[str, str]:
        public_id = f"expense-tracker/users/{user_id}/profile-{next(sequence)}"
        uploaded.append(public_id)
        return f"https://res.cloudinary.test/{public_id}", public_id

    monkeypatch.setattr(profile_routes, "upload_profile_image", upload)
    monkeypatch.setattr(profile_routes, "delete_profile_image", deleted.append)
    return {"uploaded": uploaded, "deleted": deleted}


def test_registration_requires_signup_fields_and_rejects_duplicate_email(client: TestClient) -> None:
    payload = {
        "username": "nihil",
        "first_name": "Nihil",
        "second_name": "Suresh",
        "email": "nihil@example.com",
        "phone_number": "x",
        "password": "secure password",
        "confirm_password": "secure password",
    }
    missing_second_name = {key: value for key, value in payload.items() if key != "second_name"}
    assert client.post("/auth/register", json=missing_second_name).status_code == 422
    missing_username = {key: value for key, value in payload.items() if key != "username"}
    assert client.post("/auth/register", json=missing_username).status_code == 422

    mismatched_password = {**payload, "confirm_password": "different password"}
    assert client.post("/auth/register", json=mismatched_password).status_code == 422

    created = client.post("/auth/register", json=payload)
    assert created.status_code == 201, created.text
    assert created.json()["user"]["username"] == "nihil"
    login = client.post("/auth/login", json={"identifier": "nihil@example.com", "password": "secure password"})
    assert login.status_code == 200
    headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    profile = client.get("/profile", headers=headers)
    assert profile.status_code == 200
    assert profile.json()["first_name"] == "Nihil"
    assert profile.json()["second_name"] == "Suresh"
    assert profile.json()["phone_number"] == "x"

    duplicate_email = {**payload, "first_name": "Different", "second_name": "Person"}
    assert client.post("/auth/register", json=duplicate_email).status_code == 409


def test_registration_username_allows_only_ascii_letters_and_numbers(client: TestClient) -> None:
    payload = {
        "username": "nihil2004",
        "first_name": "Nihil",
        "second_name": "Suresh",
        "email": "nihil2004@example.com",
        "phone_number": "x",
        "password": "secure password",
        "confirm_password": "secure password",
    }
    for username in ("nihil2004", "shadha2026", "Nihil123"):
        response = client.post("/auth/register", json={**payload, "username": username, "email": f"{username}@example.com"})
        assert response.status_code == 201, response.text

    for username in ("nihil 2004", "nihil_2004", "nihil-2004", "nihil.2004", "nihil@2004"):
        response = client.post("/auth/register", json={**payload, "username": username, "email": f"{username.replace(' ', '')}@example.com"})
        assert response.status_code == 422, username


def test_profile_requires_authentication(client: TestClient) -> None:
    assert client.get("/profile").status_code == 401
    assert client.request("DELETE", "/profile/account", json={"password": "correct horse battery staple"}).status_code == 401


def test_profile_update_and_theme_persist_for_user(client: TestClient) -> None:
    _, headers = register(client)
    response = client.patch("/profile", headers=headers, json={"first_name": "  Alice ", "email": "ALICE.NEW@example.com", "phone_number": "  +91 (555) 0100  "})
    assert response.status_code == 200, response.text
    assert response.json()["first_name"] == "Alice"
    assert response.json()["email"] == "alice.new@example.com"
    assert response.json()["phone_number"] == "+91 (555) 0100"
    theme = client.patch("/profile/theme", headers=headers, json={"theme_preference": "dark"})
    assert theme.status_code == 200 and theme.json()["theme_preference"] == "dark"
    assert client.get("/profile", headers=headers).json()["theme_preference"] == "dark"


def test_profile_rejects_missing_phone_and_duplicate_email(client: TestClient) -> None:
    _, alice = register(client, "alice")
    _, bob = register(client, "bob")
    missing_phone = client.patch("/profile", headers=alice, json={"first_name": "Alice", "email": "alice@example.com", "phone_number": "  "})
    duplicate_email = client.patch("/profile", headers=alice, json={"first_name": "Alice", "email": "bob@example.com", "phone_number": "123"})
    assert missing_phone.status_code == 422
    assert duplicate_email.status_code == 409
    assert client.get("/profile", headers=bob).json()["email"] == "bob@example.com"


def test_profile_fields_can_be_updated_independently(client: TestClient) -> None:
    _, headers = register(client)
    first_name = client.patch("/profile", headers=headers, json={"first_name": "Alice"})
    assert first_name.status_code == 200, first_name.text
    assert first_name.json()["first_name"] == "Alice"
    second_name = client.patch("/profile", headers=headers, json={"second_name": "Example"})
    assert second_name.status_code == 200, second_name.text
    assert second_name.json()["second_name"] == "Example"
    blank_second_name = client.patch("/profile", headers=headers, json={"second_name": "  "})
    assert blank_second_name.status_code == 422
    email = client.patch("/profile", headers=headers, json={"email": "alice.updated@example.com"})
    assert email.status_code == 200, email.text
    assert email.json()["email"] == "alice.updated@example.com"
    phone = client.patch("/profile", headers=headers, json={"phone_number": "+91 (555)"})
    assert phone.status_code == 200, phone.text
    assert phone.json()["phone_number"] == "+91 (555)"
    blank_phone = client.patch("/profile", headers=headers, json={"phone_number": " "})
    assert blank_phone.status_code == 422


def test_password_change_and_avatar_lifecycle(client: TestClient, cloudinary_mock: dict[str, list[str]]) -> None:
    _, headers = register(client)
    changed = client.post("/profile/password", headers=headers, json={"current_password": "correct horse battery staple", "new_password": "brand new secure password", "confirm_password": "brand new secure password"})
    assert changed.status_code == 204
    wrong_current = client.post("/profile/password", headers=headers, json={"current_password": "wrong password", "new_password": "another new password", "confirm_password": "another new password"})
    assert wrong_current.status_code == 400
    login = client.post("/auth/login", json={"identifier": "alice", "password": "brand new secure password"})
    assert login.status_code == 200

    preset = client.put("/profile/avatar/preset", headers=headers, json={"avatar_reference": "preset:leaf"})
    assert preset.status_code == 200 and preset.json()["avatar_reference"] == "preset:leaf"
    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 20
    uploaded = client.post("/profile/avatar/upload", headers=headers, files={"file": ("avatar.png", valid_png, "image/png")})
    assert uploaded.status_code == 200, uploaded.text
    reference = uploaded.json()["avatar_reference"]
    assert reference.startswith("https://res.cloudinary.test/")
    assert cloudinary_mock["uploaded"]
    invalid = client.post("/profile/avatar/upload", headers=headers, files={"file": ("avatar.png", b"not a png", "image/png")})
    assert invalid.status_code == 415
    too_large = client.post("/profile/avatar/upload", headers=headers, files={"file": ("large.png", b"\x89PNG\r\n\x1a\n" + b"x" * (5 * 1024 * 1024), "image/png")})
    assert too_large.status_code == 413
    removed = client.delete("/profile/avatar", headers=headers)
    assert removed.status_code == 200 and removed.json()["avatar_reference"] is None
    assert cloudinary_mock["deleted"] == cloudinary_mock["uploaded"]


def test_avatar_is_persisted_across_profile_reads_and_new_login(client: TestClient, cloudinary_mock: dict[str, list[str]]) -> None:
    _, headers = register(client)
    image_one = b"\x89PNG\r\n\x1a\n" + b"persistent first image"
    image_two = b"\x89PNG\r\n\x1a\n" + b"persistent replacement"

    first = client.post("/profile/avatar/upload", headers=headers, files={"file": ("first.png", image_one, "image/png")})
    assert first.status_code == 200, first.text
    first_reference = first.json()["avatar_reference"]
    first_public_id = cloudinary_mock["uploaded"][0]
    assert client.get("/profile", headers=headers).json()["avatar_reference"] == first_reference

    login = client.post("/auth/login", json={"identifier": "alice", "password": "correct horse battery staple"})
    assert login.status_code == 200, login.text
    new_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert client.get("/profile", headers=new_headers).json()["avatar_reference"] == first_reference

    replacement = client.post("/profile/avatar/upload", headers=new_headers, files={"file": ("replacement.png", image_two, "image/png")})
    assert replacement.status_code == 200, replacement.text
    replacement_reference = replacement.json()["avatar_reference"]
    replacement_public_id = cloudinary_mock["uploaded"][1]
    assert replacement_reference != first_reference
    assert cloudinary_mock["deleted"] == [first_public_id]

    preset = client.put("/profile/avatar/preset", headers=new_headers, json={"avatar_reference": "preset:leaf"})
    assert preset.status_code == 200
    assert client.get("/profile", headers=new_headers).json()["avatar_reference"] == "preset:leaf"
    assert cloudinary_mock["deleted"] == [first_public_id, replacement_public_id]
    assert client.post("/auth/login", json={"identifier": "alice", "password": "correct horse battery staple"}).status_code == 200

    removed = client.delete("/profile/avatar", headers=new_headers)
    assert removed.status_code == 200 and removed.json()["avatar_reference"] is None
    assert client.get("/profile", headers=new_headers).json()["avatar_reference"] is None


def test_preset_avatar_persists_across_login_and_remove_does_not_touch_presets(client: TestClient) -> None:
    _, headers = register(client)
    selected = client.put("/profile/avatar/preset", headers=headers, json={"avatar_reference": "preset:wave"})
    assert selected.status_code == 200
    login = client.post("/auth/login", json={"identifier": "alice", "password": "correct horse battery staple"})
    new_headers = {"Authorization": f"Bearer {login.json()['access_token']}"}
    assert client.get("/profile", headers=new_headers).json()["avatar_reference"] == "preset:wave"
    removed = client.delete("/profile/avatar", headers=new_headers)
    assert removed.status_code == 200 and removed.json()["avatar_reference"] is None
    assert client.get("/profile", headers=new_headers).json()["avatar_reference"] is None
    assert client.get("/profile/avatars", headers=new_headers).json()["items"]


def test_delete_user_account_requires_password_and_removes_all_user_data(client: TestClient, cloudinary_mock: dict[str, list[str]]) -> None:
    alice, alice_headers = register(client, "alice")
    _, bob_headers = register(client, "bobby")
    cash_id = client.get("/accounts", headers=alice_headers).json()["items"][0]["id"]
    transaction = client.post("/transactions/income", headers=alice_headers, json={"account_id": cash_id, "amount": "10.00", "client_transaction_id": str(uuid4())})
    loan = client.post("/loans", headers=alice_headers, json={"person_name": "Taylor", "direction": "LEND_TO", "account_id": cash_id, "amount": "2.00", "client_transaction_id": str(uuid4())})
    assert transaction.status_code == 201, transaction.text
    assert loan.status_code == 201, loan.text

    image = b"\x89PNG\r\n\x1a\n" + b"account-delete-avatar"
    uploaded = client.post("/profile/avatar/upload", headers=alice_headers, files={"file": ("avatar.png", image, "image/png")})
    assert uploaded.status_code == 200, uploaded.text
    avatar_public_id = cloudinary_mock["uploaded"][0]

    wrong_password = client.request("DELETE", "/profile/account", headers=alice_headers, json={"password": "wrong password"})
    assert wrong_password.status_code == 400
    assert client.get("/profile", headers=alice_headers).status_code == 200
    assert client.get("/transactions", headers=alice_headers).json()["total"] == 2

    removed = client.request("DELETE", "/profile/account", headers=alice_headers, json={"password": "correct horse battery staple"})
    assert removed.status_code == 204
    assert cloudinary_mock["deleted"] == [avatar_public_id]
    assert client.get("/profile", headers=alice_headers).status_code == 401
    assert client.get("/accounts", headers=alice_headers).status_code == 401
    assert client.get("/transactions", headers=alice_headers).status_code == 401
    assert client.get("/loans", headers=alice_headers).status_code == 401
    assert client.post("/auth/login", json={"identifier": "alice", "password": "correct horse battery staple"}).status_code == 401
    assert client.get("/profile", headers=bob_headers).status_code == 200

