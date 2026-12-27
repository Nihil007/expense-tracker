# Expense Tracker API V1

FastAPI backend with PostgreSQL, SQLAlchemy 2.x, Alembic migrations, Argon2 password hashes, and JWT access tokens. The initial migration creates the V1 tables and constraints. Financial records have no delete endpoint.

## Configure and install (PowerShell, from repository root)

```powershell
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r Backend/requirements.txt
Copy-Item Backend/.env.example Backend/.env
```

Only copy the example when `Backend/.env` does not already exist. Set `DATABASE_URL` to the PostgreSQL `expense_tracker` database and set `JWT_SECRET_KEY` to a random secret of at least 32 characters. Keep `.env` private; it is ignored by Git.

Profile picture uploads use Cloudinary in local development and production. Add `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` to `Backend/.env` for local runs. Set those same variables in the Render backend service's Environment settings for production. Keep `CLOUDINARY_API_SECRET` on the backend only; do not add it to frontend `VITE_*` variables. Uploaded image URLs and Cloudinary public IDs are stored on the user record, so backend disk persistence is not required for new uploads. Existing `/uploads/...` references remain supported for previously stored pictures.

## Migrate and run

```powershell
python -m alembic -c Backend/alembic.ini upgrade head
python -m uvicorn app.main:app --app-dir Backend --reload
```

Open Swagger at http://127.0.0.1:8000/docs and check the public health endpoint with:

```powershell
Invoke-RestMethod http://127.0.0.1:8000/health
```

## Tests

```powershell
$env:PYTHONPATH = "Backend"
python -m pytest Backend/tests -q
```

Tests use an isolated in-memory SQLite database. The app itself uses PostgreSQL through `DATABASE_URL`.
