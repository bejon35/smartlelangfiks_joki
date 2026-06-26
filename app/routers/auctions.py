from typing import Annotated

from fastapi import APIRouter, Depends, File, Query, UploadFile, WebSocket, status
from sqlalchemy.orm import Session

from app.core.security import get_current_user, require_roles
from app.db import get_db
from app.models.enums import AuctionStatus, UserRole
from app.models.user import User
from app.schemas.auction import (
    AuctionCreate,
    AuctionDetailResponse,
    AuctionResponse,
    AuctionUpdate,
    BidCreate,
    BidResponse,
    PriceRecommendationRequest,
    PriceRecommendationResponse,
)
from app.schemas.transaction import TransactionResponse
from app.services.auction_service import AuctionService
from app.websockets.auction_socket import handle_auction_socket, manager

router = APIRouter(prefix="/auctions", tags=["Lelang Pertanian"])


@router.post("/price-recommendation", response_model=PriceRecommendationResponse)
def price_recommendation(payload: PriceRecommendationRequest, _: Annotated[User, Depends(get_current_user)]):
    return AuctionService.price_recommendation(payload)


@router.post("", response_model=AuctionResponse, status_code=status.HTTP_201_CREATED)
def create_auction(
    payload: AuctionCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_roles(UserRole.petani, UserRole.admin))],
):
    return AuctionService.create(db, payload, current_user)


@router.patch("/{auction_id}", response_model=AuctionResponse)
def update_auction(
    auction_id: int,
    payload: AuctionUpdate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
):
    return AuctionService.update(db, auction_id, payload, current_user)


@router.post("/{auction_id}/image", response_model=AuctionResponse)
async def upload_product_image(
    auction_id: int,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    file: UploadFile = File(...),
):
    return await AuctionService.upload_image(db, auction_id, file, current_user)


@router.get("", response_model=list[AuctionResponse])
def list_auctions(
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(get_current_user)],
    status_filter: AuctionStatus | None = Query(default=None, alias="status"),
    category: str | None = None,
    keyword: str | None = None,
):
    return AuctionService.list_for_user(db, current_user, status_filter, category, keyword)


@router.get("/history/me", response_model=list[AuctionResponse])
def my_auction_history(db: Annotated[Session, Depends(get_db)], current_user: Annotated[User, Depends(get_current_user)]):
    return AuctionService.history(db, current_user)


@router.get("/{auction_id}", response_model=AuctionDetailResponse)
def auction_detail(auction_id: int, db: Annotated[Session, Depends(get_db)], current_user: Annotated[User, Depends(get_current_user)]):
    return AuctionService.detail(db, auction_id, current_user)


@router.post("/{auction_id}/bid", response_model=BidResponse, status_code=status.HTTP_201_CREATED)
async def place_bid(
    auction_id: int,
    payload: BidCreate,
    db: Annotated[Session, Depends(get_db)],
    current_user: Annotated[User, Depends(require_roles(UserRole.pembeli))],
):
    bid = AuctionService.place_bid(db, auction_id, payload, current_user)
    await manager.broadcast_bid(auction_id, AuctionService.bid_payload(bid), highest_bid=bid.amount)
    return bid


@router.post("/{auction_id}/close", response_model=TransactionResponse | AuctionResponse)
async def close_auction(auction_id: int, db: Annotated[Session, Depends(get_db)], current_user: Annotated[User, Depends(get_current_user)]):
    result = AuctionService.close(db, auction_id, current_user)
    await manager.broadcast_auction_end(auction_id)
    return result


@router.websocket("/{auction_id}/live")
async def auction_live_socket(websocket: WebSocket, auction_id: int):
    await handle_auction_socket(websocket, auction_id)
