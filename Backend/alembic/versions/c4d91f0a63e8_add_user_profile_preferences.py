"""add user profile and preferences

Revision ID: c4d91f0a63e8
Revises: a2c8e41f5b72
Create Date: 2026-12-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "c4d91f0a63e8"
down_revision: Union[str, None] = "a2c8e41f5b72"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("full_name", sa.String(length=120), nullable=True))
    op.add_column("users", sa.Column("phone_number", sa.Text(), nullable=True))
    op.add_column("users", sa.Column("avatar_reference", sa.String(length=512), nullable=True))
    op.add_column("users", sa.Column("theme_preference", sa.String(length=10), server_default="system", nullable=False))
    op.create_check_constraint("ck_users_theme_preference", "users", "theme_preference IN ('light', 'dark', 'system')")


def downgrade() -> None:
    op.drop_constraint("ck_users_theme_preference", "users", type_="check")
    op.drop_column("users", "theme_preference")
    op.drop_column("users", "avatar_reference")
    op.drop_column("users", "phone_number")
    op.drop_column("users", "full_name")
