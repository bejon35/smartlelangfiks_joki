from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.models.enums import AuctionStatus


class PriceRecommendationRequest(BaseModel):
    category: Literal["Sayur", "Buah"]
    quantity: float = Field(ge=1, description="Minimal berat produk adalah 1 kg")
    unit: str = Field(default="kg", max_length=30)
    quality_grade: str | None = Field(default="A", max_length=30)
    harvest_date: date | None = None


class PriceRecommendationResponse(BaseModel):
    min_price: float
    recommended_price: float
    max_price: float
    recommended_unit_price: float
    confidence: float
    explanation: str


class AuctionCreate(BaseModel):
    title: str = Field(min_length=3, max_length=160)
    category: Literal["Sayur", "Buah"]
    description: str | None = None
    quantity: float = Field(ge=1, description="Minimal berat produk adalah 1 kg")
    unit: str = Field(default="kg", max_length=30)
    quality_grade: str | None = Field(default="A", max_length=30)
    harvest_location: str | None = Field(default=None, max_length=160)
    harvest_date: datetime | None = None
    base_price: float = Field(gt=0, description="Harga pembuka ditentukan oleh penjual; rekomendasi AI hanya sebagai acuan")
    min_bid_increment: float = Field(default=1000, gt=0)
    image_url: str | None = None
    start_time: datetime
    end_time: datetime

    @model_validator(mode="after")
    def validate_time(self):
        if self.end_time <= self.start_time:
            raise ValueError("end_time harus lebih besar dari start_time")
        return self


class AuctionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=160)
    category: Literal["Sayur", "Buah"] | None = None
    description: str | None = None
    quantity: float | None = Field(default=None, ge=1)
    unit: str | None = Field(default=None, max_length=30)
    quality_grade: str | None = Field(default=None, max_length=30)
    harvest_location: str | None = Field(default=None, max_length=160)
    harvest_date: datetime | None = None
    base_price: float | None = Field(default=None, gt=0)
    min_bid_increment: float | None = Field(default=None, gt=0)
    image_url: str | None = None
    status: AuctionStatus | None = None


class BidCreate(BaseModel):
    amount: float = Field(gt=0)


class BidResponse(BaseModel):
    id: int
    auction_id: int
    buyer_id: int
    buyer_name: str | None = None
    amount: float
    created_at: datetime

    model_config = {"from_attributes": True}


class AuctionResponse(BaseModel):
    id: int
    seller_id: int
    product_id: int
    title: str
    category: str
    description: str | None
    quantity: float
    unit: str
    quality_grade: str | None
    harvest_location: str | None
    harvest_date: datetime | None
    base_price: float
    current_price: float
    ai_min_price: float | None
    ai_recommended_price: float | None
    ai_max_price: float | None
    price_basis: str | None
    min_bid_increment: float
    image_url: str | None
    start_time: datetime
    end_time: datetime
    status: AuctionStatus
    winner_id: int | None
    created_at: datetime

    model_config = {"from_attributes": True}


class AuctionDetailResponse(AuctionResponse):
    bids: list[BidResponse] = []
