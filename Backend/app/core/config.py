from pathlib import Path

from pydantic import SecretStr
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_env: str = "development"
    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/expense_tracker"
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173,http://localhost:8081"
    jwt_secret_key: SecretStr | None = None
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    cloudinary_cloud_name: str | None = None
    cloudinary_api_key: str | None = None
    cloudinary_api_secret: SecretStr | None = None
    uploads_dir: Path = Path(__file__).resolve().parents[2] / "uploads"

    model_config = SettingsConfigDict(env_file=(".env", "Backend/.env"), extra="ignore")


settings = Settings()
