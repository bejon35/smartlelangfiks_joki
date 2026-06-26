from datetime import datetime

from pydantic import BaseModel, Field

from app.models.enums import PaymentMethod, PaymentStatus, ShippingStatus, TransactionStatus


class TransactionResponse(BaseModel):
    id: int
    auction_id: int
    buyer_id: int
    seller_id: int
    final_price: float
    status: TransactionStatus
    shipping_status: ShippingStatus | None = None
    shipping_address: str | None = None
    courier: str | None = None
    tracking_number: str | None = None
    estimated_delivery: str | None = None
    shipped_at: datetime | None = None
    delivered_at: datetime | None = None
    created_at: datetime
    payment_deadline: datetime

    model_config = {"from_attributes": True}


class ShipmentUpdate(BaseModel):
    shipping_address: str | None = Field(default=None, max_length=500)
    address: str | None = Field(default=None, max_length=500)
    estimated_delivery: str | None = Field(default=None, max_length=120)
    courier: str | None = Field(default=None, max_length=80)
    tracking_number: str | None = Field(default=None, max_length=120)
    shipping_status: ShippingStatus | None = None
    status: ShippingStatus | None = None


class PaymentCreate(BaseModel):
    transaction_id: int
    method: PaymentMethod = PaymentMethod.qris
    amount: float | None = Field(default=None, gt=0)


class PaymentResponse(BaseModel):
    id: int
    transaction_id: int
    invoice_no: str
    method: PaymentMethod
    provider: str
    sandbox_ref: str
    amount: float
    qr_payload: str | None = None
    payment_url: str | None = None
    status: PaymentStatus
    created_at: datetime
    paid_at: datetime | None
    payment_deadline: datetime | None = None

    model_config = {"from_attributes": True}


class PaymentSimulationRequest(BaseModel):
    status: PaymentStatus = PaymentStatus.paid
