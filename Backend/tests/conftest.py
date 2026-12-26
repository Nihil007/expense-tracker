from collections.abc import Generator

import pytest
from fastapi.testclient import TestClient
from pydantic import SecretStr
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import StaticPool

from app.core.config import settings
from app.database.base import Base
from app.database.session import get_db
from app.main import app
from app import models  # noqa: F401


@pytest.fixture()
def client(monkeypatch: pytest.MonkeyPatch, tmp_path) -> Generator[TestClient, None, None]:
    engine = create_engine("sqlite+pysqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    Base.metadata.create_all(engine)
    testing_sessions = sessionmaker(bind=engine, autoflush=False, autocommit=False)
    monkeypatch.setattr(settings, "jwt_secret_key", SecretStr("test-only-secret-key-that-is-long-enough"))
    uploads_dir = tmp_path / "uploads"
    monkeypatch.setattr(settings, "uploads_dir", uploads_dir)
    upload_mount = next(route for route in app.routes if getattr(route, "path", None) == "/uploads")
    monkeypatch.setattr(upload_mount.app, "directory", str(uploads_dir))
    monkeypatch.setattr(upload_mount.app, "all_directories", [str(uploads_dir)])

    def override_get_db() -> Generator[Session, None, None]:
        db = testing_sessions()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as test_client:
        yield test_client
    app.dependency_overrides.clear()
    Base.metadata.drop_all(engine)
    engine.dispose()


def register(client: TestClient, username: str = "alice") -> tuple[dict, dict[str, str]]:
    response = client.post("/auth/register", json={"username": username, "first_name": "Alice", "second_name": "Example", "email": f"{username}@example.com", "phone_number": "+91 1234567890", "password": "correct horse battery staple", "confirm_password": "correct horse battery staple"})
    assert response.status_code == 201, response.text
    data = response.json()
    return data, {"Authorization": f"Bearer {data['access_token']}"}


def bank_account(client: TestClient, headers: dict[str, str], name: str = "Main Bank") -> dict:
    response = client.post("/accounts", headers=headers, json={"account_name": name})
    assert response.status_code == 201, response.text
    return response.json()
