from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from typing import List, Optional
from uuid import UUID
from app.db.session import get_db
from app.models.all_models import Player, AuctionState
from app.schemas.schemas import PlayerCreate, PlayerUpdate, PlayerResponse
from app.core.constants import DEFAULT_BASE_PRICE
from app.websockets.manager import manager
from io import StringIO
import csv
import random

router = APIRouter()


async def _locked_state(db: AsyncSession) -> Optional[AuctionState]:
    result = await db.execute(select(AuctionState).where(AuctionState.id == 1).with_for_update())
    return result.scalar_one_or_none()


@router.get("/", response_model=List[PlayerResponse])
async def get_players(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Player).order_by(Player.set_number, Player.lot_order.asc().nulls_last(), Player.name))
    return result.scalars().all()


@router.post("/", response_model=PlayerResponse)
async def create_player(player: PlayerCreate, db: AsyncSession = Depends(get_db)):
    async with db.begin():
        data = player.model_dump(exclude={"sold_price"})
        # A player added by hand sits in the same set in both modes
        for layout in ("mini", "mega"):
            data[f"{layout}_set_number"] = data["set_number"]
            data[f"{layout}_set_name"] = data["set_name"]
            data[f"{layout}_base_price"] = data["base_price"]
        data["lot_order"] = random.randrange(1_000_000)
        new_player = Player(**data)
        db.add(new_player)
        state = await _locked_state(db)
        if state:
            state.remaining_players_count = (state.remaining_players_count or 0) + 1
            if state.status == "COMPLETED":
                state.status = "WAITING"
    await db.refresh(new_player)
    await manager.broadcast("PLAYERS_UPDATED", {"player_id": str(new_player.id)})
    return new_player


@router.put("/{player_id}", response_model=PlayerResponse)
async def update_player(player_id: UUID, changes: PlayerUpdate, db: AsyncSession = Depends(get_db)):
    async with db.begin():
        player = await db.get(Player, player_id)
        if player is None:
            raise HTTPException(status_code=404, detail="Player not found")
        state = await _locked_state(db)
        layout = (state.mode if state and state.mode else "MINI").lower()
        for field, value in changes.model_dump(exclude_unset=True).items():
            setattr(player, field, value)
            # Set and base-price edits apply to the current mode's layout
            if field in ("set_number", "set_name", "base_price"):
                setattr(player, f"{layout}_{field}", value)
    await db.refresh(player)
    await manager.broadcast("PLAYERS_UPDATED", {"player_id": str(player_id)})
    return player


@router.delete("/{player_id}")
async def delete_player(player_id: UUID, db: AsyncSession = Depends(get_db)):
    async with db.begin():
        state = await _locked_state(db)
        player = await db.get(Player, player_id)
        if player is None:
            raise HTTPException(status_code=404, detail="Player not found")
        if player.is_sold:
            raise HTTPException(status_code=400, detail="Cannot delete a sold player; reset the auction first")
        if player.is_retained:
            raise HTTPException(status_code=400, detail="Retained players can't be deleted (they're needed for 2027 mode)")
        if state and state.current_player_id == player_id:
            raise HTTPException(status_code=400, detail="Cannot delete the player currently up for auction")
        if state and not player.is_unsold:
            state.remaining_players_count = max((state.remaining_players_count or 0) - 1, 0)
        await db.delete(player)
    await manager.broadcast("PLAYERS_UPDATED", {"player_id": str(player_id)})
    return {"status": "deleted"}


@router.post("/bulk-upload")
async def bulk_upload_players(file: UploadFile = File(...), db: AsyncSession = Depends(get_db)):
    """CSV columns: name, role (required); nationality, age, image, base_price (rupees),
    set_number, set_name, points (optional)."""
    def opt(row, key):
        return (row.get(key) or '').strip()

    try:
        decoded = (await file.read()).decode('utf-8-sig')
        players_to_add = []
        for row in csv.DictReader(StringIO(decoded)):
            if not opt(row, 'name') or not opt(row, 'role'):
                continue
            players_to_add.append(Player(
                name=opt(row, 'name'),
                role=opt(row, 'role'),
                nationality=opt(row, 'nationality') or 'India',
                age=int(opt(row, 'age')) if opt(row, 'age') else None,
                image=opt(row, 'image') or None,
                base_price=float(opt(row, 'base_price')) if opt(row, 'base_price') else DEFAULT_BASE_PRICE,
                set_number=int(opt(row, 'set_number')) if opt(row, 'set_number') else 1,
                set_name=opt(row, 'set_name') or "Marquee Players",
                points=int(opt(row, 'points')) if opt(row, 'points') else 0,
                lot_order=random.randrange(1_000_000),
            ))
    except (ValueError, UnicodeDecodeError) as e:
        raise HTTPException(status_code=400, detail=f"Invalid CSV: {e}")

    if players_to_add:
        async with db.begin():
            db.add_all(players_to_add)
            state = await _locked_state(db)
            if state:
                state.remaining_players_count = (state.remaining_players_count or 0) + len(players_to_add)
                if state.status == "COMPLETED":
                    state.status = "WAITING"
        await manager.broadcast("PLAYERS_UPDATED", {"count": len(players_to_add)})
    return {"status": "success", "count": len(players_to_add)}
