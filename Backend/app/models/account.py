from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import Boolean, CheckConstraint, DateTime, ForeignKey, Index, String, UniqueConstraint, Uuid, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class Account(Base):
    __tablename__ = "accounts"
    __table_args__ = (
        CheckConstraint("account_type IN ('CASH', 'BANK')", name="ck_accounts_type"),
        UniqueConstraint("id", "user_id", name="uq_accounts_id_user"),
        Index("uq_accounts_one_cash_per_user", "user_id", unique=True, postgresql_where=text("account_type = 'CASH'"), sqlite_where=text("account_type = 'CASH'")),
        Index("uq_accounts_bank_name_per_user", "user_id", text("lower(account_name)"), unique=True, postgresql_where=text("account_type = 'BANK'"), sqlite_where=text("account_type = 'BANK'")),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    account_name: Mapped[str] = mapped_column(String(100), nullable=False)
    account_type: Mapped[str] = mapped_column(String(10), nullable=False)
    is_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True, server_default=text("true"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped["User"] = relationship(back_populates="accounts")
