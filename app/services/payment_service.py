from datetime import datetime, timezone
from uuid import uuid4

from fastapi import HTTPException, UploadFile
from sqlalchemy.orm import Session, joinedload

from app.core.paths import UPLOAD_DIR
from app.models.enums import PaymentMethod, PaymentStatus, TransactionStatus, UserRole
from app.models.payment import Payment
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.transaction import PaymentCreate, PaymentSimulationRequest
from app.services.transaction_service import TransactionService


class PaymentService:
    @staticmethod
    def _get_transaction(db: Session, transaction_id: int) -> Transaction:
        TransactionService.expire_overdue_payments(db)
        transaction = (
            db.query(Transaction)
            .options(
                joinedload(Transaction.shipping),
                joinedload(Transaction.payments),
                joinedload(Transaction.auction),
            )
            .filter(Transaction.id == transaction_id)
            .first()
        )
        if not transaction:
            raise HTTPException(status_code=404, detail="Transaksi tidak ditemukan")
        return transaction

    @staticmethod
    def _get_payment(db: Session, payment_id: int) -> Payment:
        TransactionService.expire_overdue_payments(db)
        payment = (
            db.query(Payment)
            .options(joinedload(Payment.transaction).joinedload(Transaction.auction))
            .filter(Payment.id == payment_id)
            .first()
        )
        if not payment:
            raise HTTPException(status_code=404, detail="Pembayaran tidak ditemukan")
        return payment

    @staticmethod
    def ensure_payment_access(transaction: Transaction, user: User) -> None:
        allowed = user.role == UserRole.admin or transaction.buyer_id == user.id or transaction.seller_id == user.id
        if not allowed:
            raise HTTPException(status_code=403, detail="Anda tidak memiliki akses ke pembayaran ini")

    @staticmethod
    def _ensure_transaction_payable(transaction: Transaction) -> None:
        if transaction.status == TransactionStatus.cancelled:
            raise HTTPException(
                status_code=400,
                detail="Batas pembayaran 30 menit telah habis. Transaksi dibatalkan dan lelang dibuka kembali.",
            )
        if transaction.status == TransactionStatus.paid:
            raise HTTPException(status_code=400, detail="Transaksi sudah dibayar")
        if transaction.status != TransactionStatus.pending_payment:
            raise HTTPException(status_code=400, detail="Transaksi tidak berada pada tahap pembayaran")

    @staticmethod
    def _ensure_not_paid(db: Session, transaction_id: int) -> None:
        paid_payment = (
            db.query(Payment)
            .filter(Payment.transaction_id == transaction_id, Payment.status == PaymentStatus.paid)
            .first()
        )
        if paid_payment:
            raise HTTPException(status_code=400, detail="Transaksi sudah memiliki pembayaran paid")

    @staticmethod
    def _apply_method(payment: Payment, method: PaymentMethod) -> None:
        """Konfigurasi invoice aktif sesuai metode yang dipilih pengguna."""
        payment.method = method
        payment.qr_payload = None
        payment.payment_url = None
        payment.paid_at = None
        payment.status = PaymentStatus.pending

        if method == PaymentMethod.cash:
            payment.provider = "cash-proof"
        elif method == PaymentMethod.qris:
            payment.provider = "qris-sandbox"
            payment.qr_payload = (
                f"QRIS|transaction_id={payment.transaction_id}|"
                f"invoice={payment.invoice_no}|amount={payment.amount:.0f}"
            )
        elif method == PaymentMethod.e_wallet:
            payment.provider = "ewallet-sandbox"
            payment.payment_url = f"/web/index.html#simulate-wallet/{payment.invoice_no}"
        else:
            payment.provider = "local-sandbox"

    @staticmethod
    def create_invoice(db: Session, payload: PaymentCreate, user: User) -> Payment:
        transaction = PaymentService._get_transaction(db, payload.transaction_id)
        PaymentService.ensure_payment_access(transaction, user)
        PaymentService._ensure_transaction_payable(transaction)

        if user.role == UserRole.petani:
            raise HTTPException(status_code=403, detail="Invoice hanya dapat dibuat pembeli pemenang atau admin")
        if user.role == UserRole.pembeli and transaction.buyer_id != user.id:
            raise HTTPException(status_code=403, detail="Pembeli hanya dapat membayar transaksi miliknya")

        PaymentService._ensure_not_paid(db, transaction.id)
        if payload.amount is not None and float(payload.amount) != float(transaction.final_price):
            raise HTTPException(status_code=400, detail="Payment amount harus sesuai winner price")

        existing = (
            db.query(Payment)
            .filter(
                Payment.transaction_id == transaction.id,
                Payment.status.in_([PaymentStatus.pending, PaymentStatus.waiting_confirmation]),
            )
            .order_by(Payment.created_at.desc(), Payment.id.desc())
            .first()
        )
        if existing:
            # Selama belum diajukan, metode boleh diganti. Ini memastikan pilihan
            # Cash benar-benar memunculkan area unggah bukti foto pada frontend.
            if existing.status == PaymentStatus.pending and existing.method != payload.method:
                PaymentService._apply_method(existing, payload.method)
                db.commit()
                db.refresh(existing)
            return existing

        invoice_no = f"INV-{datetime.now(timezone.utc).strftime('%Y%m%d')}-{uuid4().hex[:8].upper()}"
        payment = Payment(
            transaction_id=transaction.id,
            invoice_no=invoice_no,
            method=payload.method,
            provider="local-sandbox",
            sandbox_ref=f"SANDBOX-{uuid4().hex}",
            amount=transaction.final_price,
            status=PaymentStatus.pending,
        )
        PaymentService._apply_method(payment, payload.method)
        db.add(payment)
        db.commit()
        db.refresh(payment)
        payment.transaction = transaction
        return payment

    @staticmethod
    def list_for_user(db: Session, user: User) -> list[Payment]:
        TransactionService.expire_overdue_payments(db)
        query = db.query(Payment).join(Transaction).options(joinedload(Payment.transaction))
        if user.role == UserRole.pembeli:
            query = query.filter(Transaction.buyer_id == user.id)
        elif user.role == UserRole.petani:
            query = query.filter(Transaction.seller_id == user.id)
        elif user.role != UserRole.admin:
            raise HTTPException(status_code=403, detail="Role tidak valid")
        return query.order_by(Payment.created_at.desc()).all()

    @staticmethod
    def detail(db: Session, payment_id: int, user: User) -> Payment:
        payment = PaymentService._get_payment(db, payment_id)
        PaymentService.ensure_payment_access(payment.transaction, user)
        return payment

    @staticmethod
    async def upload_cash_proof(db: Session, payment_id: int, proof: UploadFile, user: User) -> Payment:
        payment = PaymentService._get_payment(db, payment_id)
        PaymentService.ensure_payment_access(payment.transaction, user)
        PaymentService._ensure_transaction_payable(payment.transaction)

        if user.role == UserRole.petani:
            raise HTTPException(status_code=403, detail="Penjual tidak dapat mengunggah bukti pembayaran pembeli")
        if user.role == UserRole.pembeli and payment.transaction.buyer_id != user.id:
            raise HTTPException(status_code=403, detail="Pembeli hanya dapat mengunggah bukti untuk transaksinya sendiri")
        if user.role not in {UserRole.pembeli, UserRole.admin}:
            raise HTTPException(status_code=403, detail="Hanya pembeli terkait atau admin yang dapat mengunggah bukti cash")
        if payment.method != PaymentMethod.cash:
            raise HTTPException(status_code=400, detail="Unggah bukti hanya tersedia untuk metode pembayaran cash")
        if payment.status == PaymentStatus.paid:
            raise HTTPException(status_code=400, detail="Pembayaran sudah lunas dan bukti tidak dapat diganti")

        allowed_types = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp",
        }
        extension = allowed_types.get((proof.content_type or "").lower())
        if not extension:
            raise HTTPException(status_code=400, detail="Bukti transaksi harus berupa gambar JPG, PNG, atau WEBP")

        content = await proof.read()
        max_size = 5 * 1024 * 1024
        if not content:
            raise HTTPException(status_code=400, detail="File bukti transaksi kosong")
        if len(content) > max_size:
            raise HTTPException(status_code=400, detail="Ukuran bukti transaksi maksimal 5 MB")

        upload_dir = UPLOAD_DIR / "payment-proofs"
        upload_dir.mkdir(parents=True, exist_ok=True)
        filename = f"payment-{payment.id}-{uuid4().hex}{extension}"
        target = upload_dir / filename
        target.write_bytes(content)

        old_url = payment.payment_url or ""
        if old_url.startswith("/uploads/payment-proofs/"):
            old_file = UPLOAD_DIR.parent / old_url.lstrip("/")
            if old_file.exists() and old_file.resolve() != target.resolve():
                old_file.unlink(missing_ok=True)

        payment.payment_url = f"/uploads/payment-proofs/{filename}"
        payment.status = PaymentStatus.waiting_confirmation
        db.commit()
        db.refresh(payment)
        return payment

    @staticmethod
    def simulate_or_confirm(db: Session, payment_id: int, payload: PaymentSimulationRequest, user: User) -> Payment:
        payment = PaymentService._get_payment(db, payment_id)
        PaymentService.ensure_payment_access(payment.transaction, user)
        PaymentService._ensure_transaction_payable(payment.transaction)

        if payment.status == PaymentStatus.paid:
            raise HTTPException(status_code=400, detail="Pembayaran sudah paid dan tidak boleh double payment")
        if payload.status == PaymentStatus.pending:
            raise HTTPException(status_code=400, detail="Status simulasi harus waiting_confirmation, paid, atau failed")
        if user.role == UserRole.petani:
            raise HTTPException(status_code=403, detail="Penjual tidak dapat memproses pembayaran pembeli")
        if payload.status == PaymentStatus.paid and user.role != UserRole.admin:
            raise HTTPException(status_code=403, detail="Pelunasan hanya dapat dikonfirmasi admin")
        if payload.status == PaymentStatus.paid and payment.method == PaymentMethod.cash and not payment.payment_url:
            raise HTTPException(status_code=400, detail="Pembayaran cash belum memiliki bukti transaksi gambar")
        if user.role == UserRole.pembeli and payload.status != PaymentStatus.waiting_confirmation:
            raise HTTPException(status_code=403, detail="Pembeli hanya dapat mengajukan pembayaran untuk dikonfirmasi admin")
        if user.role == UserRole.pembeli and payment.transaction.buyer_id != user.id:
            raise HTTPException(status_code=403, detail="Pembeli hanya dapat memproses pembayaran miliknya")

        payment.status = payload.status
        if payload.status == PaymentStatus.paid:
            payment.paid_at = datetime.now(timezone.utc)
            payment.transaction.status = TransactionStatus.paid
            TransactionService.ensure_shipping(db, payment.transaction)
        elif payload.status == PaymentStatus.failed:
            payment.transaction.status = TransactionStatus.pending_payment
        db.commit()
        db.refresh(payment)
        return payment
