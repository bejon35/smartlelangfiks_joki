from datetime import datetime, timedelta, timezone

from sqlalchemy import DateTime, Enum, Float, ForeignKey, Integer
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.models.enums import TransactionStatus

PAYMENT_TIMEOUT_MINUTES = 30


def as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


class Transaction(Base):
    __tablename__ = "transactions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    auction_id: Mapped[int] = mapped_column(ForeignKey("auctions.id"), unique=True, nullable=False)
    buyer_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    final_price: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[TransactionStatus] = mapped_column(Enum(TransactionStatus), default=TransactionStatus.pending_payment, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    auction = relationship("Auction", back_populates="transaction")
    buyer = relationship("User", foreign_keys=[buyer_id])
    seller = relationship("User", foreign_keys=[seller_id])
    payments = relationship("Payment", back_populates="transaction", cascade="all, delete-orphan")
    shipping = relationship("Shipping", back_populates="transaction", uselist=False, cascade="all, delete-orphan")

    @property
    def payment_deadline(self) -> datetime:
        return as_utc(self.created_at) + timedelta(minutes=PAYMENT_TIMEOUT_MINUTES)

    @property
    def shipping_status(self):
        return self.shipping.status if self.shipping else None

    @property
    def shipping_address(self):
        return self.shipping.address if self.shipping else None

    @property
    def courier(self):
        return self.shipping.courier if self.shipping else None

    @property
    def tracking_number(self):
        return self.shipping.tracking_number if self.shipping else None

    @property
    def estimated_delivery(self):
        return self.shipping.estimated_delivery if self.shipping else None

    @property
    def shipped_at(self):
        return self.shipping.shipped_at if self.shipping else None

    @property
    def delivered_at(self):
        return self.shipping.delivered_at if self.shipping else None
