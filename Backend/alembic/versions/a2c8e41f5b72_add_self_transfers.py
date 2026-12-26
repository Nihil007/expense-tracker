"""add self transfers

Revision ID: a2c8e41f5b72
Revises: 934dce3e086f
Create Date: 2026-12-28
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = "a2c8e41f5b72"
down_revision: Union[str, None] = "934dce3e086f"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column("transactions", sa.Column("destination_account_id", sa.Uuid(), nullable=True))
    op.drop_constraint("ck_transactions_type", "transactions", type_="check")
    op.drop_constraint("ck_transactions_loan_type", "transactions", type_="check")
    op.create_check_constraint(
        "ck_transactions_type",
        "transactions",
        "transaction_type IN ('INCOME', 'EXPENSE', 'LEND_TO', 'LEND_FROM', 'LEND_TO_REPAYMENT', 'LEND_FROM_REPAYMENT', 'TRANSFER')",
    )
    op.create_check_constraint(
        "ck_transactions_loan_type",
        "transactions",
        "((transaction_type IN ('LEND_TO', 'LEND_FROM', 'LEND_TO_REPAYMENT', 'LEND_FROM_REPAYMENT')) AND loan_id IS NOT NULL AND destination_account_id IS NULL) OR ((transaction_type IN ('INCOME', 'EXPENSE')) AND loan_id IS NULL AND destination_account_id IS NULL) OR (transaction_type = 'TRANSFER' AND loan_id IS NULL AND destination_account_id IS NOT NULL AND destination_account_id != account_id)",
    )
    op.create_foreign_key(
        "fk_transactions_destination_account_user",
        "transactions",
        "accounts",
        ["destination_account_id", "user_id"],
        ["id", "user_id"],
        ondelete="RESTRICT",
    )
    op.create_index(
        "ix_transactions_destination_account_user",
        "transactions",
        ["destination_account_id", "user_id"],
    )


def downgrade() -> None:
    connection = op.get_bind()
    has_transfers = connection.execute(
        sa.text("SELECT EXISTS (SELECT 1 FROM transactions WHERE transaction_type = 'TRANSFER')")
    ).scalar()
    if has_transfers:
        raise RuntimeError("Cannot downgrade self transfers while transfer records exist")

    op.drop_index("ix_transactions_destination_account_user", table_name="transactions")
    op.drop_constraint("fk_transactions_destination_account_user", "transactions", type_="foreignkey")
    op.drop_constraint("ck_transactions_loan_type", "transactions", type_="check")
    op.drop_constraint("ck_transactions_type", "transactions", type_="check")
    op.drop_column("transactions", "destination_account_id")
    op.create_check_constraint(
        "ck_transactions_type",
        "transactions",
        "transaction_type IN ('INCOME', 'EXPENSE', 'LEND_TO', 'LEND_FROM', 'LEND_TO_REPAYMENT', 'LEND_FROM_REPAYMENT')",
    )
    op.create_check_constraint(
        "ck_transactions_loan_type",
        "transactions",
        "((transaction_type IN ('LEND_TO', 'LEND_FROM', 'LEND_TO_REPAYMENT', 'LEND_FROM_REPAYMENT')) AND loan_id IS NOT NULL) OR ((transaction_type IN ('INCOME', 'EXPENSE')) AND loan_id IS NULL)",
    )
