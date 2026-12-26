from datetime import datetime
from decimal import Decimal
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKeyConstraint, Index, Numeric, String, UniqueConstraint, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.database.base import Base


class Transaction(Base):
    __tablename__ = "transactions"
    __table_args__ = (
        CheckConstraint("amount > 0", name="ck_transactions_amount_positive"),
        CheckConstraint("transaction_type IN ('INCOME', 'EXPENSE', 'LEND_TO', 'LEND_FROM', 'LEND_TO_REPAYMENT', 'LEND_FROM_REPAYMENT', 'TRANSFER')", name="ck_transactions_type"),
        CheckConstraint("((transaction_type IN ('LEND_TO', 'LEND_FROM', 'LEND_TO_REPAYMENT', 'LEND_FROM_REPAYMENT')) AND loan_id IS NOT NULL AND destination_account_id IS NULL) OR ((transaction_type IN ('INCOME', 'EXPENSE')) AND loan_id IS NULL AND destination_account_id IS NULL) OR (transaction_type = 'TRANSFER' AND loan_id IS NULL AND destination_account_id IS NOT NULL AND destination_account_id != account_id)", name="ck_transactions_loan_type"),
        ForeignKeyConstraint(["account_id", "user_id"], ["accounts.id", "accounts.user_id"], ondelete="RESTRICT", name="fk_transactions_account_user"),
        ForeignKeyConstraint(["destination_account_id", "user_id"], ["accounts.id", "accounts.user_id"], ondelete="RESTRICT", name="fk_transactions_destination_account_user"),
        ForeignKeyConstraint(["loan_id", "user_id"], ["loans.id", "loans.user_id"], ondelete="RESTRICT", name="fk_transactions_loan_user"),
        UniqueConstraint("user_id", "client_transaction_id", name="uq_transactions_client_id_per_user"),
        Index("ix_transactions_user_date", "user_id", "transaction_date"),
        Index("ix_transactions_destination_account_user", "destination_account_id", "user_id"),
        Index("ix_transactions_loan_date", "loan_id", "transaction_date"),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    account_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    destination_account_id: Mapped[UUID | None] = mapped_column(Uuid, nullable=True)
    loan_id: Mapped[UUID | None] = mapped_column(Uuid, nullable=True)
    transaction_type: Mapped[str] = mapped_column(String(24), nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    note: Mapped[str | None] = mapped_column(String(1000), nullable=True)
    client_transaction_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    transaction_date: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, server_default=func.now())
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())
