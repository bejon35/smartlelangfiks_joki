from typing import Annotated

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.security import get_current_user
from app.db import get_db
from app.models.user import User
from app.schemas.transaction import ShipmentUpdate, TransactionResponse
from app.services.transaction_service import TransactionService

router = APIRouter(prefix="/transactions", tags=["Transaksi dan Pengiriman"])


@router.get("/me", response_model=list[TransactionResponse])
def my_transactions(db: Annotated[Session, Depends(get_db)], current_user: Annotated[User, Depends(get_current_user)]):
    return TransactionService.list_for_user(db, current_user)


@router.get("/{transaction_id}", response_model=TransactionResponse)
def transaction_detail(transaction_id: int, db: Annotated[Session, Depends(get_db)], current_user: Annotated[User, Depends(get_current_user)]):
    return TransactionService.detail(db, transaction_id, current_user)


@router.patch("/{transaction_id}/shipment", response_model=TransactionResponse)
def update_shipment(
    transaction_id: int,
    payload: ShipmentUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    return TransactionService.update_shipment(db, transaction_id, payload, current_user)
