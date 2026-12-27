"""add Cloudinary public ID for user avatars

Revision ID: d790b1c42a7e
Revises: c4d91f0a63e8, d7a9e31c4b20
Create Date: 2026-12-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "d790b1c42a7e"
down_revision: Union[str, Sequence[str], None] = ("c4d91f0a63e8", "d7a9e31c4b20")
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("users", sa.Column("avatar_public_id", sa.String(length=255), nullable=True))


def downgrade() -> None:
    op.drop_column("users", "avatar_public_id")
