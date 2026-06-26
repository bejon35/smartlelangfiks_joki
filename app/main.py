import asyncio
from contextlib import suppress
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import inspect

from app.core.config import settings
from app.core.paths import FRONTEND_DIR, UPLOAD_DIR
from app.core.security import hash_password
from app.db import Base, SessionLocal, engine
from app.models import Auction, Product, User
from app.models.enums import AuctionStatus, UserRole
from app.routers import admin, auctions, auth, payments, transactions
from app.services.price_ai import recommend_price
from app.services.transaction_service import TransactionService

app = FastAPI(
    title=settings.APP_NAME,
    description=(
        "Production-ready E-SmartLelang API: clean architecture, JWT role separation, "
        "real-time auction WebSocket, optional AI price advisory, auto winner, payment, shipping, and history."
    ),
    version="3.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
FRONTEND_DIR.mkdir(parents=True, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")
app.mount("/web", StaticFiles(directory=str(FRONTEND_DIR), html=True), name="frontend")

app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(auctions.router)
app.include_router(transactions.router)
app.include_router(payments.router)


payment_expiry_task: asyncio.Task | None = None


async def payment_expiry_worker() -> None:
    """Periksa transaksi lewat waktu secara periodik selama aplikasi aktif."""
    while True:
        await asyncio.sleep(10)
        db = SessionLocal()
        try:
            TransactionService.expire_overdue_payments(db)
        finally:
            db.close()


def reset_legacy_sqlite_schema_if_needed() -> None:
    """Protect local demo runs from older pre-refactor SQLite schemas.

    Production deployments should use migrations. The ZIP demo is intentionally
    self-healing for users who run it over a previous local DB file.
    """
    if not settings.DATABASE_URL.startswith("sqlite:///./"):
        return
    db_file = Path(settings.DATABASE_URL.replace("sqlite:///./", ""))
    if not db_file.exists():
        return
    inspector = inspect(engine)
    if "auctions" in inspector.get_table_names():
        columns = {column["name"] for column in inspector.get_columns("auctions")}
        if "product_id" not in columns:
            backup = db_file.with_suffix(f".legacy-{datetime.now().strftime('%Y%m%d%H%M%S')}.db")
            db_file.rename(backup)


def seed_demo_data() -> None:
    db = SessionLocal()
    try:
        users = [
            ("Admin E-SmartLelang", "admin@lelangtani.local", "Admin123!", UserRole.admin),
            ("Petani Demo", "petani@lelangtani.local", "Petani123!", UserRole.petani),
            ("Pembeli Demo", "pembeli@lelangtani.local", "Pembeli123!", UserRole.pembeli),
            ("Pembeli Grosir", "pembeli2@lelangtani.local", "Pembeli123!", UserRole.pembeli),
        ]
        for name, email, password, role in users:
            existing = db.query(User).filter(User.email == email).first()
            if role == UserRole.admin and db.query(User).filter(User.role == UserRole.admin).first():
                continue
            if not existing:
                db.add(User(name=name, email=email, hashed_password=hash_password(password), role=role))
        db.commit()

        petani = db.query(User).filter(User.email == "petani@lelangtani.local").first()
        if petani and not db.query(Auction).first():
            now = datetime.now(timezone.utc)
            data = [
                {
                    "title": "Cabai Merah Keriting Grade A",
                    "category": "Sayur",
                    "description": "Cabai segar sortir pasar induk, siap distribusi hari ini.",
                    "quantity": 100,
                    "unit": "kg",
                    "quality_grade": "A",
                    "location": "Sidrap, Sulawesi Selatan",
                    "base": None,
                    "increment": 50000,
                    "end": now + timedelta(days=3),
                },
                {
                    "title": "Jeruk Manis Grade A",
                    "category": "Buah",
                    "description": "Jeruk manis hasil panen baru untuk pembelian grosir.",
                    "quantity": 500,
                    "unit": "kg",
                    "quality_grade": "Premium",
                    "location": "Pinrang, Sulawesi Selatan",
                    "base": None,
                    "increment": 100000,
                    "end": now + timedelta(days=5),
                },
            ]
            for item in data:
                rec = recommend_price(
                    category=item["category"],
                    quantity=item["quantity"],
                    unit=item["unit"],
                    quality_grade=item["quality_grade"],
                    harvest_date=now,
                )
                product = Product(
                    seller_id=petani.id,
                    title=item["title"],
                    category=item["category"],
                    description=item["description"],
                    quantity=item["quantity"],
                    unit=item["unit"],
                    quality_grade=item["quality_grade"],
                    harvest_location=item["location"],
                    harvest_date=now,
                )
                db.add(product)
                db.flush()
                auction = Auction(
                    seller_id=petani.id,
                    product_id=product.id,
                    base_price=rec.min_price,
                    current_price=rec.min_price,
                    ai_min_price=rec.min_price,
                    ai_recommended_price=rec.recommended_price,
                    ai_max_price=rec.max_price,
                    price_basis=rec.explanation,
                    min_bid_increment=item["increment"],
                    start_time=now - timedelta(hours=1),
                    end_time=item["end"],
                    status=AuctionStatus.open,
                )
                db.add(auction)
            db.commit()
    finally:
        db.close()


def ensure_single_active_admin() -> None:
    """Pastikan hanya satu akun admin aktif tanpa menghapus data akun lama."""
    db = SessionLocal()
    try:
        admins = (
            db.query(User)
            .filter(User.role == UserRole.admin, User.is_active.is_(True))
            .order_by(User.created_at.asc(), User.id.asc())
            .all()
        )
        for duplicate in admins[1:]:
            duplicate.is_active = False
        if len(admins) > 1:
            db.commit()
    finally:
        db.close()


@app.on_event("startup")
def on_startup() -> None:
    reset_legacy_sqlite_schema_if_needed()
    Base.metadata.create_all(bind=engine)
    if settings.SEED_DEMO_DATA:
        seed_demo_data()
    ensure_single_active_admin()


@app.on_event("startup")
async def start_payment_expiry_worker() -> None:
    global payment_expiry_task
    if payment_expiry_task is None or payment_expiry_task.done():
        payment_expiry_task = asyncio.create_task(payment_expiry_worker())


@app.on_event("shutdown")
async def stop_payment_expiry_worker() -> None:
    global payment_expiry_task
    if payment_expiry_task is not None:
        payment_expiry_task.cancel()
        with suppress(asyncio.CancelledError):
            await payment_expiry_task
        payment_expiry_task = None


@app.get("/", include_in_schema=False)
def root():
    """Arah awal aplikasi selalu menuju beranda frontend."""
    return RedirectResponse(url="/web/index.html", status_code=307)


@app.get("/health", tags=["Health Check"])
def health():
    return {
        "message": "E-SmartLelang API aktif",
        "docs": "/docs",
        "frontend": "/web/index.html",
        "architecture": ["routers", "services", "models", "schemas", "websockets"],
        "roles": ["admin", "petani", "pembeli"],
        "features": [
            "JWT authentication dan validasi role ketat",
            "dashboard petani, pembeli, dan admin dipisahkan",
            "AI price range: min_price, recommended_price, max_price",
            "saran harga AI bersifat opsional; harga pembuka ditentukan penjual",
            "bid real-time melalui WebSocket",
            "auto winner: highest bid, tie earliest bid wins",
            "payment cash dengan bukti gambar, QRIS sandbox, e-wallet sandbox",
            "batas pembayaran 30 menit dan pembukaan ulang lelang otomatis",
            "satu akun admin aktif",
            "shipping tracking: packed, shipped, delivered",
        ],
        "demo_accounts": {
            "admin": "admin@lelangtani.local / Admin123!",
            "petani": "petani@lelangtani.local / Petani123!",
            "pembeli": "pembeli@lelangtani.local / Pembeli123!",
            "pembeli_2": "pembeli2@lelangtani.local / Pembeli123!",
        },
    }
