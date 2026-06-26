from __future__ import annotations

from datetime import datetime, timezone
from typing import Iterable
from uuid import uuid4

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session, joinedload

from app.core.paths import UPLOAD_DIR
from app.models.auction import Auction
from app.models.bid import Bid
from app.models.enums import AuctionStatus, TransactionStatus, UserRole
from app.models.product import Product
from app.models.shipping import Shipping
from app.models.transaction import Transaction
from app.models.user import User
from app.schemas.auction import AuctionCreate, AuctionUpdate, BidCreate, PriceRecommendationRequest
from app.services.price_ai import quantity_to_kg, recommend_price
from app.services.transaction_service import TransactionService

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)


def as_utc(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc)


class AuctionService:
    @staticmethod
    def price_recommendation(payload: PriceRecommendationRequest):
        return recommend_price(
            category=payload.category,
            quantity=payload.quantity,
            unit=payload.unit,
            quality_grade=payload.quality_grade,
            harvest_date=payload.harvest_date,
        )

    @staticmethod
    def _base_query(db: Session):
        return db.query(Auction).options(joinedload(Auction.product), joinedload(Auction.bids).joinedload(Bid.buyer))

    @staticmethod
    def _get(db: Session, auction_id: int) -> Auction:
        auction = AuctionService._base_query(db).filter(Auction.id == auction_id).first()
        if not auction:
            raise HTTPException(status_code=404, detail="Lelang tidak ditemukan")
        return auction

    @staticmethod
    def _ensure_owner_or_admin(auction: Auction, user: User) -> None:
        if user.role == UserRole.admin:
            return
        if user.role == UserRole.petani and auction.seller_id == user.id:
            return
        raise HTTPException(status_code=403, detail="Akses lelang ditolak")

    @staticmethod
    def _validate_product_weight(quantity: float, unit: str) -> None:
        if quantity_to_kg(quantity, unit) < 1:
            raise HTTPException(status_code=422, detail="Minimal berat produk adalah 1 kg")

    @staticmethod
    def _calculate_ai_reference(*, category: str, quantity: float, unit: str, quality_grade: str | None, harvest_date) -> tuple[float, float, float, str]:
        # Rekomendasi AI hanya disimpan sebagai referensi pasar dan tidak membatasi harga penjual.
        rec = recommend_price(category=category, quantity=quantity, unit=unit, quality_grade=quality_grade, harvest_date=harvest_date)
        return rec.min_price, rec.recommended_price, rec.max_price, rec.explanation

    @staticmethod
    def create(db: Session, payload: AuctionCreate, user: User) -> Auction:
        if user.role not in {UserRole.petani, UserRole.admin}:
            raise HTTPException(status_code=403, detail="Hanya petani atau admin yang dapat membuat lelang")
        AuctionService._validate_product_weight(payload.quantity, payload.unit)
        ai_min, ai_rec, ai_max, basis = AuctionService._calculate_ai_reference(
            category=payload.category,
            quantity=payload.quantity,
            unit=payload.unit,
            quality_grade=payload.quality_grade,
            harvest_date=payload.harvest_date,
        )
        product = Product(
            seller_id=user.id,
            title=payload.title,
            category=payload.category,
            description=payload.description,
            quantity=payload.quantity,
            unit=payload.unit,
            quality_grade=payload.quality_grade,
            harvest_location=payload.harvest_location,
            harvest_date=payload.harvest_date,
            image_url=payload.image_url,
        )
        db.add(product)
        db.flush()
        auction = Auction(
            seller_id=user.id,
            product_id=product.id,
            base_price=payload.base_price,
            current_price=payload.base_price,
            ai_min_price=ai_min,
            ai_recommended_price=ai_rec,
            ai_max_price=ai_max,
            price_basis=basis,
            min_bid_increment=payload.min_bid_increment,
            start_time=payload.start_time,
            end_time=payload.end_time,
            status=AuctionStatus.open,
        )
        db.add(auction)
        db.commit()
        return AuctionService._get(db, auction.id)

    @staticmethod
    def update(db: Session, auction_id: int, payload: AuctionUpdate, user: User) -> Auction:
        auction = AuctionService._get(db, auction_id)
        AuctionService._ensure_owner_or_admin(auction, user)
        if auction.status != AuctionStatus.open:
            raise HTTPException(status_code=400, detail="Lelang yang sudah ditutup tidak dapat diedit")

        data = payload.model_dump(exclude_unset=True)
        product_fields = {"title", "category", "description", "quantity", "unit", "quality_grade", "harvest_location", "harvest_date", "image_url"}
        for field, value in data.items():
            if field in product_fields:
                setattr(auction.product, field, value)

        if "quantity" in data or "unit" in data:
            AuctionService._validate_product_weight(auction.product.quantity, auction.product.unit)

        if "base_price" in data:
            ai_min, ai_rec, ai_max, basis = AuctionService._calculate_ai_reference(
                category=auction.product.category,
                quantity=auction.product.quantity,
                unit=auction.product.unit,
                quality_grade=auction.product.quality_grade,
                harvest_date=auction.product.harvest_date,
            )
            auction.base_price = data["base_price"]
            auction.current_price = data["base_price"] if not auction.bids else auction.current_price
            auction.ai_min_price = ai_min
            auction.ai_recommended_price = ai_rec
            auction.ai_max_price = ai_max
            auction.price_basis = basis

        if "min_bid_increment" in data:
            auction.min_bid_increment = data["min_bid_increment"]
        if "status" in data:
            auction.status = data["status"]

        db.commit()
        return AuctionService._get(db, auction.id)

    @staticmethod
    async def upload_image(db: Session, auction_id: int, file: UploadFile, user: User) -> Auction:
        auction = AuctionService._get(db, auction_id)
        AuctionService._ensure_owner_or_admin(auction, user)

        allowed_types = {
            "image/jpeg": ".jpg",
            "image/png": ".png",
            "image/webp": ".webp",
        }
        extension = allowed_types.get((file.content_type or "").lower())
        if not extension:
            raise HTTPException(status_code=400, detail="Gambar produk harus berformat JPG, PNG, atau WEBP")

        content = await file.read()
        if not content:
            raise HTTPException(status_code=400, detail="File gambar produk kosong")
        if len(content) > 8 * 1024 * 1024:
            raise HTTPException(status_code=400, detail="Ukuran gambar produk maksimal 8 MB")

        filename = f"product-{auction_id}-{uuid4().hex}{extension}"
        path = UPLOAD_DIR / filename
        path.write_bytes(content)

        old_url = auction.product.image_url or ""
        if old_url.startswith("/uploads/") and "/payment-proofs/" not in old_url:
            old_file = UPLOAD_DIR.parent / old_url.lstrip("/")
            if old_file.exists() and old_file.resolve() != path.resolve():
                old_file.unlink(missing_ok=True)

        auction.product.image_url = f"/uploads/{filename}"
        db.commit()
        return AuctionService._get(db, auction.id)

    @staticmethod
    def list_for_user(db: Session, user: User, status_filter: AuctionStatus | None = None, category: str | None = None, keyword: str | None = None) -> list[Auction]:
        TransactionService.expire_overdue_payments(db)
        AuctionService.close_expired(db)
        query = db.query(Auction).options(joinedload(Auction.product))
        if user.role == UserRole.petani:
            query = query.filter(Auction.seller_id == user.id)
        elif user.role == UserRole.pembeli:
            query = query.filter(Auction.status == AuctionStatus.open)
        elif user.role != UserRole.admin:
            raise HTTPException(status_code=403, detail="Role tidak valid")
        if status_filter:
            query = query.filter(Auction.status == status_filter)
        if category:
            query = query.join(Product).filter(Product.category.ilike(f"%{category}%"))
        if keyword:
            query = query.join(Product).filter(Product.title.ilike(f"%{keyword}%"))
        return query.order_by(Auction.created_at.desc()).all()

    @staticmethod
    def history(db: Session, user: User) -> list[Auction]:
        TransactionService.expire_overdue_payments(db)
        query = db.query(Auction).options(joinedload(Auction.product))
        if user.role == UserRole.admin:
            return query.order_by(Auction.created_at.desc()).all()
        if user.role == UserRole.petani:
            return query.filter(Auction.seller_id == user.id).order_by(Auction.created_at.desc()).all()
        return (
            query.join(Bid, Bid.auction_id == Auction.id)
            .filter(Bid.buyer_id == user.id)
            .distinct()
            .order_by(Auction.created_at.desc())
            .all()
        )

    @staticmethod
    def detail(db: Session, auction_id: int, user: User) -> Auction:
        TransactionService.expire_overdue_payments(db)
        auction = AuctionService._get(db, auction_id)
        if user.role == UserRole.admin:
            return auction
        if user.role == UserRole.petani and auction.seller_id != user.id:
            raise HTTPException(status_code=403, detail="Petani hanya dapat melihat lelang sendiri")
        if user.role == UserRole.pembeli and auction.status not in {AuctionStatus.open, AuctionStatus.closed}:
            raise HTTPException(status_code=403, detail="Pembeli tidak dapat melihat lelang ini")
        return auction

    @staticmethod
    def place_bid(db: Session, auction_id: int, payload: BidCreate, user: User) -> Bid:
        TransactionService.expire_overdue_payments(db)
        if user.role != UserRole.pembeli:
            raise HTTPException(status_code=403, detail="Hanya akun pembeli yang dapat melakukan bid")
        auction = AuctionService._get(db, auction_id)
        now = datetime.now(timezone.utc)
        if auction.status != AuctionStatus.open:
            raise HTTPException(status_code=400, detail="Auction closed tidak bisa di-bid")
        if as_utc(auction.end_time) <= now:
            AuctionService.close(db, auction_id, actor=None)
            raise HTTPException(status_code=400, detail="Auction closed tidak bisa di-bid")
        if auction.seller_id == user.id:
            raise HTTPException(status_code=403, detail="Petani tidak boleh bid pada lelang sendiri")
        minimum_bid = auction.current_price + auction.min_bid_increment
        if payload.amount < minimum_bid:
            raise HTTPException(status_code=400, detail=f"Bid minimal harus {minimum_bid:,.0f}")
        bid = Bid(auction_id=auction.id, buyer_id=user.id, amount=payload.amount)
        auction.current_price = payload.amount
        db.add(bid)
        db.commit()
        db.refresh(bid)
        bid.buyer = user
        return bid

    @staticmethod
    def close(db: Session, auction_id: int, actor: User | None) -> Transaction | Auction:
        auction = AuctionService._get(db, auction_id)
        if actor is not None:
            AuctionService._ensure_owner_or_admin(auction, actor)
        if auction.status == AuctionStatus.closed:
            return auction.transaction or auction

        # Hanya bid pada ronde aktif yang dapat menjadi pemenang. Saat pembayaran
        # kedaluwarsa, start_time dipindahkan dan ronde baru dimulai tanpa menghapus
        # riwayat bid lama.
        highest_bid = (
            db.query(Bid)
            .filter(Bid.auction_id == auction.id, Bid.created_at >= auction.start_time)
            .order_by(Bid.amount.desc(), Bid.created_at.asc(), Bid.id.asc())
            .first()
        )
        auction.status = AuctionStatus.closed
        if not highest_bid:
            db.commit()
            return auction

        auction.winner_id = highest_bid.buyer_id
        transaction = db.query(Transaction).filter(Transaction.auction_id == auction.id).first()
        if not transaction:
            transaction = Transaction(
                auction_id=auction.id,
                buyer_id=highest_bid.buyer_id,
                seller_id=auction.seller_id,
                final_price=highest_bid.amount,
                status=TransactionStatus.pending_payment,
            )
            db.add(transaction)
        else:
            # Satu auction tetap memakai satu record transaksi agar struktur database
            # tidak berubah. Pada ronde baru, data pemenang dan tenggat diinisialisasi ulang.
            transaction.buyer_id = highest_bid.buyer_id
            transaction.seller_id = auction.seller_id
            transaction.final_price = highest_bid.amount
            transaction.status = TransactionStatus.pending_payment
            transaction.created_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(transaction)
        return transaction

    @staticmethod
    def close_expired(db: Session) -> list[int]:
        TransactionService.expire_overdue_payments(db)
        now = datetime.now(timezone.utc)
        expired = db.query(Auction).filter(Auction.status == AuctionStatus.open, Auction.end_time <= now).all()
        closed: list[int] = []
        for auction in expired:
            AuctionService.close(db, auction.id, actor=None)
            closed.append(auction.id)
        return closed

    @staticmethod
    def bid_payload(bid: Bid) -> dict:
        return {
            "id": bid.id,
            "auction_id": bid.auction_id,
            "buyer_id": bid.buyer_id,
            "buyer_name": bid.buyer.name if bid.buyer else None,
            "amount": bid.amount,
            "created_at": bid.created_at.isoformat(),
        }
