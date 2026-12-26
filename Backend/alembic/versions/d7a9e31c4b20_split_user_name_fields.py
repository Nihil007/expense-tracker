"""split profile name into first and second name fields

Revision ID: d7a9e31c4b20
Revises: a6f3c42d9b11
Create Date: 2027-01-03
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d7a9e31c4b20"
down_revision: Union[str, None] = "a6f3c42d9b11"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("second_name", sa.String(length=120), nullable=True))
    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT id, first_name FROM users WHERE first_name IS NOT NULL")).mappings().all()
    for row in rows:
        parts = (row["first_name"] or "").split(maxsplit=1)
        first_name = parts[0] if parts else None
        second_name = parts[1] if len(parts) > 1 else None
        bind.execute(
            sa.text("UPDATE users SET first_name = :first_name, second_name = :second_name WHERE id = :user_id"),
            {"first_name": first_name, "second_name": second_name, "user_id": row["id"]},
        )


def downgrade() -> None:
    bind = op.get_bind()
    rows = bind.execute(sa.text("SELECT id, first_name, second_name FROM users")).mappings().all()
    for row in rows:
        parts = [part.strip() for part in (row["first_name"], row["second_name"]) if part and part.strip()]
        bind.execute(
            sa.text("UPDATE users SET first_name = :first_name WHERE id = :user_id"),
            {"first_name": " ".join(parts) or None, "user_id": row["id"]},
        )
    op.drop_column("users", "second_name")
