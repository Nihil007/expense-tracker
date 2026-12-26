# Expense Tracker

Expense Tracker workspace with separate React web and Expo Android apps, a shared TypeScript package, and the V1 FastAPI backend in `Backend/`.

## Requirements

- Node.js 20.19+ or 22.12+, pnpm 10+
- Python 3.11+
- PostgreSQL for database connectivity (the API health endpoint itself does not require a database connection)
- Expo Go or an Android emulator for the mobile app

## Install

```sh
pnpm install
python -m venv .venv
# Windows PowerShell:
.venv\Scripts\Activate.ps1
# macOS/Linux: source .venv/bin/activate
pip install -r Backend/requirements.txt
Copy-Item Backend/.env.example Backend/.env # only if Backend/.env does not exist
```

Set `DATABASE_URL` and `JWT_SECRET_KEY` in `Backend/.env`. The database URL must point to PostgreSQL; use a random JWT secret of at least 32 characters.

## Run independently

Run each command from the repository root in its own terminal:

```sh
pnpm dev:web
pnpm dev:mobile
pnpm dev:api
```

The web app is served by Vite at http://localhost:5173. Expo prints a QR code and connection options; press `a` to open an Android emulator. The API is at http://localhost:8000, with health at http://localhost:8000/health and Swagger at http://localhost:8000/docs.

The backend can also be started after activating the virtual environment with:

```sh
python -m alembic -c Backend/alembic.ini upgrade head
python -m uvicorn app.main:app --reload --app-dir Backend
```

## Workspace layout

```text
apps/
  mobile/              Expo + Expo Router Android client
  web/                 React + Vite web client
Backend/               FastAPI, PostgreSQL, SQLAlchemy and Alembic
packages/
  shared/              Shared TypeScript and Zod package
docs/                  Project notes
```

Web and mobile remain separate apps. Dexie and Expo SQLite are dependencies for future offline storage work. Shared default currency is INR (₹).
