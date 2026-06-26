from enum import Enum


class UserRole(str, Enum):
    admin = "admin"
    petani = "petani"
    pembeli = "pembeli"


class AuctionStatus(str, Enum):
    draft = "draft"
    open = "open"
    closed = "closed"
    cancelled = "cancelled"


class TransactionStatus(str, Enum):
    pending_payment = "pending_payment"
    paid = "paid"
    cancelled = "cancelled"


class PaymentMethod(str, Enum):
    cash = "cash"
    qris = "qris"
    e_wallet = "e_wallet"


class PaymentStatus(str, Enum):
    pending = "pending"
    waiting_confirmation = "waiting_confirmation"
    paid = "paid"
    failed = "failed"


class ShippingStatus(str, Enum):
    packed = "packed"
    shipped = "shipped"
    delivered = "delivered"
