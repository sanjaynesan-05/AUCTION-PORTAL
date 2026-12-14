from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.session import get_db
from app.services.auction_service import place_bid, confirm_sale, mark_unsold, reset_auction_logic, get_auction_state
from app.schemas.schemas import BidRequest, SaleRequest, UnsoldRequest, AuctionStateResponse, ResetRequest
from app.models.all_models import AuctionState, Player, Bid, Team
from sqlalchemy import select, update
from app.websockets.manager import manager
from uuid import UUID
from typing import Optional

router = APIRouter()

@router.get("/state", response_model=AuctionStateResponse)
async def get_state(db: AsyncSession = Depends(get_db)):
    state = await get_auction_state(db)
    return state

@router.post("/bid")
async def bid(bid_request: BidRequest, db: AsyncSession = Depends(get_db)):
    try:
        state = await place_bid(amount=bid_request.amount, team_id=bid_request.team_id, session=db)
        return {"status": "success", "current_bid": state.current_bid}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

@router.post("/confirm-sale")
async def confirm(sale: Optional[SaleRequest] = None, db: AsyncSession = Depends(get_db)):
    try:
        await confirm_sale(
            db,
            player_id=sale.player_id if sale else None,
            team_id=sale.team_id if sale else None,
            amount=sale.amount if sale else None,
        )
        return {"status": "success"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/mark-unsold")
async def unsold(request: Optional[UnsoldRequest] = None, db: AsyncSession = Depends(get_db)):
    try:
        await mark_unsold(db, player_id=request.player_id if request else None)
        return {"status": "success"}
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/reset")
async def reset(request: Optional[ResetRequest] = None, db: AsyncSession = Depends(get_db)):
    """Start over. Body {"mode": "MINI" | "MEGA"} switches mode; no body keeps the current one."""
    try:
        await reset_auction_logic(db, mode=request.mode if request else None)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return {"status": "reset_complete"}

@router.post("/select-player/{player_id}")
async def select_player(player_id: UUID, db: AsyncSession = Depends(get_db)):
    # Simple logic to select a player for auction
    async with db.begin():
        result = await db.execute(select(AuctionState).where(AuctionState.id == 1).with_for_update())
        state = result.scalar_one()
        
        if state.status == "ACTIVE" and state.current_bidder_id:
            raise HTTPException(status_code=400, detail="Cannot switch player while bid is active")
            
        player = await db.get(Player, player_id)
        if not player:
            raise HTTPException(status_code=404, detail="Player not found")
        if player.is_sold:
            raise HTTPException(status_code=400, detail="Player already sold")

        # Bringing back an unsold player (accelerated round) puts them back in the pool
        if player.is_unsold:
            player.is_unsold = False
            state.remaining_players_count = (state.remaining_players_count or 0) + 1

        state.current_player_id = player_id
        state.status = "ACTIVE"
        state.current_bid = 0
        state.current_bidder_id = None
        state.version += 1

    await manager.broadcast("PLAYER_SELECTED", {"player_id": str(player_id)})
    return {"status": "success"}

@router.get("/all-bids")
async def get_all_bids(db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Bid, Player.name, Team.code)
        .join(Player, Bid.player_id == Player.id)
        .join(Team, Bid.team_id == Team.id)
        .order_by(Bid.timestamp.desc())
    )
    bids = []
    for row in result.all():
        bid, player_name, team_code = row
        bids.append({
            "id": str(bid.id),
            "player_name": player_name,
            "team_code": team_code,
            "amount": float(bid.amount),  # rupees, like every other endpoint
            "timestamp": bid.timestamp.isoformat()
        })
    return bids
