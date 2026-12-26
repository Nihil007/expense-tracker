# Initial architecture

- `apps/web`: browser client and future IndexedDB/Dexie storage.
- `apps/mobile`: Expo Router client and future Expo SQLite storage.
- `Backend`: independent FastAPI service, configured for PostgreSQL and SQLAlchemy.
- `packages/shared`: platform-neutral TypeScript contracts and Zod validation.

The backend has V1 persistence models and migrations. User ownership is enforced in API queries and with composite database foreign keys.
