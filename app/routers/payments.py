from typing import Annotated

from fastapi import APIRouter, Depends, File, UploadFile, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db import get_db
from app.models.user import User
from app.schemas.transaction import PaymentCreate, PaymentResponse, PaymentSimulationRequest
from app.services.payment_service import PaymentService

router = APIRouter(prefix="/payments", tags=["Payment Gateway Sandbox"])


@router.post("/invoices", response_model=PaymentResponse, status_code=status.HTTP_201_CREATED)
def create_invoice(payload: PaymentCreate, db: Annotated[Session, Depends(get_db)], current_user: Annotated[User, Depends(get_current_user)]):
    return PaymentService.create_invoice(db, payload, current_user)


@router.get("/history", response_model=list[PaymentResponse])
def payment_history(db: Annotated[Session, Depends(get_db)], current_user: Annotated[User, Depends(get_current_user)]):
    return PaymentService.list_for_user(db, current_user)


@router.get("/{payment_id}", response_model=PaymentResponse)
def payment_detail(payment_id: int, db: Annotated[Session, Depends(get_db)], current_user: Annotated[User, Depends(get_current_user)]):
    return PaymentService.detail(db, payment_id, current_user)


@router.post("/{payment_id}/proof", response_model=PaymentResponse)
async def upload_cash_payment_proof(
    payment_id: int,
    proof: Annotated[UploadFile, File(description="Bukti transaksi cash dalam format JPG, PNG, atau WEBP")],
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    """Unggah bukti transaksi untuk metode cash.

    Unggahan otomatis mengubah status pembayaran menjadi menunggu konfirmasi,
    tetapi tidak pernah langsung melunasi transaksi. Pelunasan tetap hanya
    dapat dikonfirmasi oleh admin.
    """
    return await PaymentService.upload_cash_proof(db, payment_id, proof, current_user)


@router.post("/{payment_id}/simulate", response_model=PaymentResponse)
def simulate_payment(
    payment_id: int,
    payload: PaymentSimulationRequest,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    return PaymentService.simulate_or_confirm(db, payment_id, payload, current_user)
