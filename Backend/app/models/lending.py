from datetime import datetime
from uuid import UUID, uuid4

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, ForeignKeyConstraint, Index, String, UniqueConstraint, Uuid, func, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class LendingPerson(Base):
    __tablename__ = "lending_people"
    __table_args__ = (UniqueConstraint("id", "user_id", name="uq_lending_people_id_user"), Index("uq_lending_people_name_per_user", "user_id", text("lower(person_name)"), unique=True))

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    person_name: Mapped[str] = mapped_column(String(120), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped["User"] = relationship(back_populates="lending_people")
    loans: Mapped[list["Loan"]] = relationship(back_populates="person")


class Loan(Base):
    __tablename__ = "loans"
    __table_args__ = (
        CheckConstraint("direction IN ('LEND_TO', 'LEND_FROM')", name="ck_loans_direction"),
        ForeignKeyConstraint(["person_id", "user_id"], ["lending_people.id", "lending_people.user_id"], ondelete="RESTRICT", name="fk_loans_person_user"),
        UniqueConstraint("id", "user_id", name="uq_loans_id_user"),
        Index("uq_loans_person_direction_per_user", "user_id", "person_id", "direction", unique=True),
    )

    id: Mapped[UUID] = mapped_column(Uuid, primary_key=True, default=uuid4)
    user_id: Mapped[UUID] = mapped_column(Uuid, ForeignKey("users.id", ondelete="RESTRICT"), nullable=False, index=True)
    person_id: Mapped[UUID] = mapped_column(Uuid, nullable=False)
    direction: Mapped[str] = mapped_column(String(10), nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    person: Mapped[LendingPerson] = relationship(back_populates="loans")
