from datetime import datetime, timedelta, timezone

from fastapi import HTTPException
from sqlalchemy.orm import Session, joinedload

from app.models.auction import Auction
from app.models.enums import AuctionStatus, PaymentStatus, ShippingStatus, TransactionStatus, UserRole
from app.models.payment import Payment
from app.models.shipping import Shipping
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.transaction import ShipmentUpdate

PAYMENT_TIMEOUT_MINUTES = 30
REOPEN_AUCTION_MINUTES = 30


def as_utc(value: datetime) -> datetime:
    """Normalisasi datetime SQLite yang kadang dikembalikan tanpa timezone."""
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


class TransactionService:
    @staticmethod
    def payment_deadline(transaction: Transaction) -> datetime:
        return as_utc(transaction.created_at) + timedelta(minutes=PAYMENT_TIMEOUT_MINUTES)

    @staticmethod
    def expire_overdue_payments(db: Session) -> list[int]:
        """Batalkan transaksi yang tidak dibayar dalam 30 menit dan buka ronde lelang baru.

        Struktur database tidak diubah. Batas waktu dihitung dari ``created_at``
        transaksi. Bid lama tetap tersimpan sebagai riwayat, tetapi ronde baru dimulai
        dari harga pembuka dan hanya bid setelah ``start_time`` baru yang akan dipakai
        untuk menentukan pemenang berikutnya.
        """
        now = datetime.now(timezone.utc)
        cutoff = now - timedelta(minutes=PAYMENT_TIMEOUT_MINUTES)
        overdue = (
            db.query(Transaction)
            .options(
                joinedload(Transaction.auction),
                joinedload(Transaction.payments),
                joinedload(Transaction.shipping),
            )
            .filter(
                Transaction.status == TransactionStatus.pending_payment,
                Transaction.created_at <= cutoff,
            )
            .all()
        )
        if not overdue:
            return []

        expired_ids: list[int] = []
        for transaction in overdue:
            # Tandai seluruh invoice aktif sebagai gagal/kedaluwarsa. Invoice paid
            # tidak mungkin berada pada transaksi pending_payment, tetapi tetap
            # dilindungi agar tidak pernah diturunkan statusnya.
            for payment in transaction.payments:
                if payment.status != PaymentStatus.paid:
                    payment.status = PaymentStatus.failed

            transaction.status = TransactionStatus.cancelled
            auction = transaction.auction
            if auction:
                auction.status = AuctionStatus.open
                auction.winner_id = None
                auction.current_price = auction.base_price
                auction.start_time = now
                auction.end_time = now + timedelta(minutes=REOPEN_AUCTION_MINUTES)

            expired_ids.append(transaction.id)

        db.commit()
        return expired_ids

    @staticmethod
    def _get(db: Session, transaction_id: int) -> Transaction:
        TransactionService.expire_overdue_payments(db)
        transaction = (
            db.query(Transaction)
            .options(joinedload(Transaction.shipping), joinedload(Transaction.auction))
            .filter(Transaction.id == transaction_id)
            .first()
        )
        if not transaction:
            raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan")
        return transaction

    @staticmethod
    def ensure_access(transaction: Transaction, user: User) -> None:
        allowed = user.role == UserRole.admin or transaction.buyer_id == user.id or transaction.seller_id == user.id
        if not allowed:
            raise HTTPException(status_code=403, detail="Anda tidak memiliki akses ke transaksi ini")

    @staticmethod
    def list_for_user(db: Session, user: User) -> list[Transaction]:
        TransactionService.expire_overdue_payments(db)
        query = db.query(Transaction).options(joinedload(Transaction.shipping), joinedload(Transaction.auction))
        if user.role == UserRole.admin:
            return query.order_by(Transaction.created_at.desc()).all()
        if user.role == UserRole.pembeli:
            query = query.filter(Transaction.buyer_id == user.id)
        elif user.role == UserRole.petani:
            query = query.filter(Transaction.seller_id == user.id)
        else:
            raise HTTPException(status_code=403, detail="Role tidak valid")
        return query.order_by(Transaction.created_at.desc()).all()

    @staticmethod
    def detail(db: Session, transaction_id: int, user: User) -> Transaction:
        transaction = TransactionService._get(db, transaction_id)
        TransactionService.ensure_access(transaction, user)
        return transaction

    @staticmethod
    def ensure_shipping(db: Session, transaction: Transaction) -> Shipping:
        if transaction.shipping:
            return transaction.shipping
        shipping = Shipping(transaction_id=transaction.id, status=ShippingStatus.packed)
        db.add(shipping)
        db.flush()
        transaction.shipping = shipping
        return shipping

    @staticmethod
    def update_shipment(db: Session, transaction_id: int, payload: ShipmentUpdate, user: User) -> Transaction:
        transaction = TransactionService._get(db, transaction_id)
        TransactionService.ensure_access(transaction, user)
        shipping = TransactionService.ensure_shipping(db, transaction)
        data = payload.model_dump(exclude_unset=True)
        if not data:
            return transaction

        if data.get("address") and not data.get("shipping_address"):
            data["shipping_address"] = data["address"]
        if data.get("status") and not data.get("shipping_status"):
            data["shipping_status"] = data["status"]

        if user.role == UserRole.pembeli:
            forbidden = set(data) - {"shipping_address", "address"}
            if forbidden:
                raise HTTPException(status_code=403, detail="Pembeli hanya dapat mengisi alamat pengiriman")
            shipping.address = data.get("shipping_address") or shipping.address
        elif user.role in {UserRole.petani, UserRole.admin}:
            if user.role == UserRole.petani and transaction.seller_id != user.id:
                raise HTTPException(status_code=403, detail="Petani hanya dapat mengatur pengiriman transaksinya sendiri")
            if "shipping_address" in data:
                shipping.address = data["shipping_address"]
            if "courier" in data:
                shipping.courier = data["courier"]
            if "tracking_number" in data:
                shipping.tracking_number = data["tracking_number"]
            if "estimated_delivery" in data:
                shipping.estimated_delivery = data["estimated_delivery"]
            if data.get("shipping_status"):
                shipping.status = data["shipping_status"]
                now = datetime.now(timezone.utc)
                if shipping.status == ShippingStatus.shipped and not shipping.shipped_at:
                    shipping.shipped_at = now
                if shipping.status == ShippingStatus.delivered and not shipping.delivered_at:
                    shipping.delivered_at = now
        else:
            raise HTTPException(status_code=403, detail="Role tidak valid")

        db.commit()
        return TransactionService._get(db, transaction_id)
