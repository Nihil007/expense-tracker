"""rename profile full name to first name without dropping data

Revision ID: a6f3c42d9b11
Revises: c4d91f0a63e8
Create Date: 2027-01-02
"""
from typing import Sequence, Union

from alembic import op


revision: str = "a6f3c42d9b11"
down_revision: Union[str, None] = "c4d91f0a63e8"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.alter_column("users", "full_name", new_column_name="first_name")


def downgrade() -> None:
    op.alter_column("users", "first_name", new_column_name="full_name")
