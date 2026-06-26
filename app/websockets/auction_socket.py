from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Any
from uuid import uuid4

from fastapi import WebSocket, WebSocketDisconnect
from sqlalchemy.orm import joinedload

from app.db import SessionLocal
from app.models.auction import Auction
from app.models.bid import Bid
from app.models.enums import AuctionStatus
from app.services.auction_service import AuctionService


class AuctionConnectionManager:
    def __init__(self) -> None:
        self.active: dict[int, dict[str, dict[str, Any]]] = {}

    async def connect(self, auction_id: int, websocket: WebSocket, *, name: str, role: str) -> str:
        await websocket.accept()
        connection_id = uuid4().hex
        self.active.setdefault(auction_id, {})[connection_id] = {
            "socket": websocket,
            "name": (name or "Pengunjung")[:60],
            "role": (role or "guest")[:20],
            "joined_at": datetime.now(timezone.utc).isoformat(),
        }
        await self.broadcast(auction_id, {"event": "user_join", "participants": self.participants(auction_id)})
        return connection_id

    async def disconnect(self, auction_id: int, connection_id: str) -> None:
        if auction_id in self.active:
            self.active[auction_id].pop(connection_id, None)
            if not self.active[auction_id]:
                self.active.pop(auction_id, None)
        await self.broadcast(auction_id, {"event": "user_leave", "participants": self.participants(auction_id)})

    def participants(self, auction_id: int) -> list[dict[str, str]]:
        return [
            {"name": item["name"], "role": item["role"], "joined_at": item["joined_at"]}
            for item in self.active.get(auction_id, {}).values()
        ]

    async def broadcast(self, auction_id: int, payload: dict[str, Any]) -> None:
        dead: list[str] = []
        for connection_id, item in list(self.active.get(auction_id, {}).items()):
            try:
                await item["socket"].send_json(payload)
            except Exception:
                dead.append(connection_id)
        for connection_id in dead:
            self.active.get(auction_id, {}).pop(connection_id, None)

    async def broadcast_bid(self, auction_id: int, bid: dict[str, Any], highest_bid: float) -> None:
        await self.broadcast(
            auction_id,
            {
                "event": "bid_update",
                "bid": bid,
                "highest_bid": highest_bid,
                "participants": self.participants(auction_id),
            },
        )

    async def broadcast_timer(self, auction_id: int, remaining_seconds: int) -> None:
        await self.broadcast(auction_id, {"event": "auction_timer", "remaining_seconds": remaining_seconds})

    async def broadcast_auction_end(self, auction_id: int) -> None:
        await self.broadcast(auction_id, {"event": "auction_end", "participants": self.participants(auction_id)})


manager = AuctionConnectionManager()


def _auction_snapshot(auction_id: int) -> dict[str, Any]:
    db = SessionLocal()
    try:
        auction = (
            db.query(Auction)
            .options(joinedload(Auction.product), joinedload(Auction.bids).joinedload(Bid.buyer))
            .filter(Auction.id == auction_id)
            .first()
        )
        if not auction:
            return {"event": "error", "message": "Lelang tidak ditemukan"}
        latest_bids = sorted(auction.bids, key=lambda bid: (bid.amount, bid.created_at), reverse=True)[:10]
        end_time = auction.end_time if auction.end_time.tzinfo else auction.end_time.replace(tzinfo=timezone.utc)
        remaining = max(int((end_time - datetime.now(timezone.utc)).total_seconds()), 0)
        return {
            "event": "state",
            "auction_id": auction.id,
            "status": auction.status.value,
            "highest_bid": auction.current_price,
            "remaining_seconds": remaining,
            "participants": manager.participants(auction_id),
            "bids": [AuctionService.bid_payload(bid) for bid in latest_bids],
        }
    finally:
        db.close()


async def _timer_loop(auction_id: int) -> None:
    while auction_id in manager.active:
        db = SessionLocal()
        try:
            auction = db.query(Auction).filter(Auction.id == auction_id).first()
            if not auction:
                await manager.broadcast(auction_id, {"event": "error", "message": "Lelang tidak ditemukan"})
                return
            end_time = auction.end_time if auction.end_time.tzinfo else auction.end_time.replace(tzinfo=timezone.utc)
            remaining = max(int((end_time - datetime.now(timezone.utc)).total_seconds()), 0)
            await manager.broadcast_timer(auction_id, remaining)
            if remaining <= 0 and auction.status == AuctionStatus.open:
                AuctionService.close(db, auction_id, actor=None)
                await manager.broadcast_auction_end(auction_id)
                return
        finally:
            db.close()
        await asyncio.sleep(5)


async def handle_auction_socket(websocket: WebSocket, auction_id: int) -> None:
    name = websocket.query_params.get("name", "Pengunjung")
    role = websocket.query_params.get("role", "guest")
    connection_id = await manager.connect(auction_id, websocket, name=name, role=role)
    timer_task = asyncio.create_task(_timer_loop(auction_id))
    try:
        await websocket.send_json(_auction_snapshot(auction_id))
        while True:
            message = await websocket.receive_text()
            if message.lower() in {"ping", "refresh"}:
                await websocket.send_json(_auction_snapshot(auction_id))
    except WebSocketDisconnect:
        pass
    finally:
        timer_task.cancel()
        await manager.disconnect(auction_id, connection_id)
