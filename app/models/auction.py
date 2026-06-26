from datetime import datetime, timezone

from sqlalchemy import DateTime, Enum, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db import Base
from app.models.enums import AuctionStatus


class Auction(Base):
    __tablename__ = "auctions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    seller_id: Mapped[int] = mapped_column(ForeignKey("users.id"), nullable=False, index=True)
    product_id: Mapped[int] = mapped_column(ForeignKey("products.id"), nullable=False, unique=True)
    base_price: Mapped[float] = mapped_column(Float, nullable=False)
    current_price: Mapped[float] = mapped_column(Float, nullable=False)
    ai_min_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_recommended_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    ai_max_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    price_basis: Mapped[str | None] = mapped_column(Text, nullable=True)
    min_bid_increment: Mapped[float] = mapped_column(Float, nullable=False, default=1000)
    start_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    end_time: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    status: Mapped[AuctionStatus] = mapped_column(Enum(AuctionStatus), default=AuctionStatus.open, nullable=False, index=True)
    winner_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))

    seller = relationship("User", back_populates="auctions", foreign_keys=[seller_id])
    winner = relationship("User", foreign_keys=[winner_id])
    product = relationship("Product", back_populates="auction")
    bids = relationship("Bid", back_populates="auction", cascade="all, delete-orphan")
    transaction = relationship("Transaction", back_populates="auction", uselist=False)

    @property
    def title(self) -> str:
        return self.product.title if self.product else ""

    @property
    def category(self) -> str:
        return self.product.category if self.product else ""

    @property
    def description(self) -> str | None:
        return self.product.description if self.product else None

    @property
    def quantity(self) -> float:
        return self.product.quantity if self.product else 0

    @property
    def unit(self) -> str:
        return self.product.unit if self.product else "kg"

    @property
    def quality_grade(self) -> str | None:
        return self.product.quality_grade if self.product else None

    @property
    def harvest_location(self) -> str | None:
        return self.product.harvest_location if self.product else None

    @property
    def harvest_date(self):
        return self.product.harvest_date if self.product else None

    @property
    def image_url(self) -> str | None:
        return self.product.image_url if self.product else None
