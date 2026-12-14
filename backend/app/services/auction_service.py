from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, update, delete, func, desc, true, cast, Integer
from app.models.all_models import Team, Player, Bid, AuctionState
from app.websockets.manager import manager
from app.core.constants import (
    LAKH, CRORE, DEFAULT_PURSE, MAX_SQUAD_SIZE, MAX_OVERSEAS, MODE_MINI, MODE_MEGA, MODES,
)
from decimal import Decimal
from typing import Optional
from uuid import UUID


def to_money(value) -> Decimal:
    """Rupee amount as a 2-decimal Decimal, matching the Numeric(12, 2) columns."""
    return Decimal(str(value)).quantize(Decimal("0.01"))

async def count_remaining_players(session: AsyncSession) -> int:
    """Players still to go under the hammer: neither sold nor already marked unsold."""
    return await session.scalar(
        select(func.count(Player.id)).where(Player.is_sold == False, Player.is_unsold == False)  # noqa: E712
    )


def is_overseas(player: Player) -> bool:
    return (player.nationality or "India").strip().lower() != "india"


async def overseas_limit_reached(session: AsyncSession, team: Team, player: Player) -> bool:
    """True if buying `player` would take `team` past MAX_OVERSEAS overseas players."""
    if not is_overseas(player):
        return False
    count = await session.scalar(
        select(func.count(Player.id)).where(
            Player.team_id == team.id,
            Player.is_sold == True,  # noqa: E712
            func.lower(func.coalesce(Player.nationality, "India")) != "india",
        )
    )
    return (count or 0) >= MAX_OVERSEAS


def get_bid_increment(current_bid_rupees: float) -> float:
    """IPL bid increment (in rupees) for the next raise above ``current_bid_rupees``.

    +5L up to 1 Cr, +10L up to 2 Cr, +20L up to 5 Cr, +25L above that.
    Mirrors getNextBidIncrement in src/store/useAuctionStore.ts.
    """
    if current_bid_rupees < 1 * CRORE:
        return 5 * LAKH
    if current_bid_rupees < 2 * CRORE:
        return 10 * LAKH
    if current_bid_rupees < 5 * CRORE:
        return 20 * LAKH
    return 25 * LAKH


async def get_auction_state(session: AsyncSession):
    result = await session.execute(select(AuctionState).where(AuctionState.id == 1))
    state = result.scalar_one_or_none()
    if not state:
        # Initialize if not exists
        count = await count_remaining_players(session)
        state = AuctionState(id=1, status="WAITING", remaining_players_count=count)
        session.add(state)
        await session.commit()
        await session.refresh(state)
    return state

async def place_bid(amount: float, team_id: UUID, session: AsyncSession):
    async with session.begin():
        # 1. LOCK state
        result = await session.execute(
            select(AuctionState).where(AuctionState.id == 1).with_for_update()
        )
        state = result.scalar_one()
        
        # 2. STRICT Validations inside Lock
        if state.status != "ACTIVE":
            raise ValueError("Auction not active")
        
        if state.current_player_id is None:
             raise ValueError("No player selected")
             
        # Double check player status inside transaction
        player = await session.get(Player, state.current_player_id)
        if player.is_sold:
             raise ValueError("Player already sold")

        if team_id: # Real bid from a team
            base_price_val = float(player.base_price)
            current_bid_val = float(state.current_bid)

            # Opening bid: at least the base price, or the opening price the auctioneer announced
            if state.current_bidder_id is None:
                opening = max(base_price_val, current_bid_val)
                if amount < opening - 0.5:
                    raise ValueError(f"Opening bid must be at least ₹{int(opening / LAKH)}L")
            else:
                min_next = current_bid_val + get_bid_increment(current_bid_val)
                if amount < min_next - 0.5:  # tolerate float rounding
                    raise ValueError(
                        f"Bid too low. Next valid bid is at least ₹{int(min_next / LAKH)}L"
                    )
        else: # Admin price adjustment
            pass

        if team_id:
            if state.current_bidder_id == team_id:
                 raise ValueError("Self-bidding not allowed")
                 
            team = await session.get(Team, team_id)
            if team is None:
                 raise ValueError("Team not found")
            if team.purse_balance < to_money(amount):
                 raise ValueError("Insufficient funds")
            if team.players_count >= MAX_SQUAD_SIZE:
                 raise ValueError("Squad full")
            if await overseas_limit_reached(session, team, player):
                 raise ValueError(f"Overseas limit reached ({MAX_OVERSEAS} players)")
        
        # 3. Update
        state.current_bid = amount
        if team_id:
            state.current_bidder_id = team_id
        
        state.version += 1
        
        # 4. Log (Only if team provided)
        if team_id:
            bid = Bid(
                player_id=state.current_player_id, 
                team_id=team_id, 
                amount=amount
            )
            session.add(bid)
        
    # 5. Broadcast (After Commit)
    await manager.broadcast("BID_UPDATE", { "amount": amount, "team_id": str(team_id) if team_id else None })
    return state

async def confirm_sale(
    session: AsyncSession,
    player_id: Optional[UUID] = None,
    team_id: Optional[UUID] = None,
    amount: Optional[float] = None,
):
    """Sell the player currently up for auction.

    The auctioneer names the winning team and final price (in rupees). If they
    are omitted, the last team bid recorded in the auction state is used.
    Raises ValueError for any rule violation; nothing is written in that case.
    """
    async with session.begin():  # Start Transaction
        # 1. Lock Auction State (Pessimistic Lock)
        result = await session.execute(
            select(AuctionState).where(AuctionState.id == 1).with_for_update()
        )
        state = result.scalar_one()

        if state.current_player_id is None:
            raise ValueError("No player is currently up for auction")
        if player_id is not None and player_id != state.current_player_id:
            raise ValueError("That player is not the one currently up for auction")

        winning_team_id = team_id or state.current_bidder_id
        if winning_team_id is None:
            raise ValueError("No winning team given and no team has bid")

        sale_amount = to_money(amount if amount is not None else state.current_bid)

        # 2. Fetch Entities
        player = await session.get(Player, state.current_player_id)
        team = await session.get(Team, winning_team_id)
        if player is None:
            raise ValueError("Current player no longer exists")
        if team is None:
            raise ValueError("Team not found")

        # 3. CRITICAL Validations
        if player.is_sold:
            raise ValueError("Player already sold")
        if sale_amount <= 0:
            raise ValueError("Sale price must be greater than zero")
        if player.base_price is not None and sale_amount < to_money(player.base_price):
            raise ValueError(
                f"Sale price is below base price (₹{int(player.base_price / LAKH)}L)"
            )
        if to_money(team.purse_balance) < sale_amount:
            raise ValueError(f"{team.code or team.name} has insufficient purse")
        if (team.players_count or 0) >= MAX_SQUAD_SIZE:
            raise ValueError(f"{team.code or team.name} squad is full")
        if await overseas_limit_reached(session, team, player):
            raise ValueError(f"{team.code or team.name} already has {MAX_OVERSEAS} overseas players")

        # 4. Execute Transfer
        team.purse_balance = to_money(team.purse_balance) - sale_amount
        player.is_sold = True
        player.team_id = team.id
        player.sold_price = sale_amount

        # 5. Update Team Count
        team.players_count = (team.players_count or 0) + 1
        team.total_points = (team.total_points or 0) + (player.points or 0)

        # 6. Record the winning bid in the bid log
        session.add(Bid(player_id=player.id, team_id=team.id, amount=sale_amount))

        # 7. Reset State for Next Player
        state.current_bid = 0
        state.current_bidder_id = None
        state.remaining_players_count = max((state.remaining_players_count or 0) - 1, 0)
        state.version += 1
        state.status = "WAITING"
        state.current_player_id = None

        # 8. Check for Auction Completion
        if state.remaining_players_count <= 0:
            state.status = "COMPLETED"

    # 9. Post-Commit Broadcast (Safe)
    await manager.broadcast("PLAYER_SOLD", {
        "player_id": str(player.id),
        "sold_price": float(sale_amount),
        "team_id": str(team.id)
    })

    # Leaderboard update
    leaderboard = await get_leaderboard(session)
    await manager.broadcast("LEADERBOARD_UPDATE", leaderboard)

    if state.status == "COMPLETED":
        await manager.broadcast("AUCTION_COMPLETED", {
            "winner": leaderboard[0] if leaderboard else None
        })

    return state

async def mark_unsold(session: AsyncSession, player_id: Optional[UUID] = None):
    """The player currently up for auction goes unsold. Raises ValueError on rule violations."""
    async with session.begin():
        result = await session.execute(
            select(AuctionState).where(AuctionState.id == 1).with_for_update()
        )
        state = result.scalar_one()

        if state.current_player_id is None:
            raise ValueError("No player is currently up for auction")
        if player_id is not None and player_id != state.current_player_id:
            raise ValueError("That player is not the one currently up for auction")

        player = await session.get(Player, state.current_player_id)
        if player is None:
            raise ValueError("Current player no longer exists")
        if player.is_sold:
            raise ValueError("Player already sold")

        player.is_unsold = True

        state.current_bid = 0
        state.current_bidder_id = None
        state.current_player_id = None
        state.remaining_players_count = max((state.remaining_players_count or 0) - 1, 0)
        state.version += 1
        state.status = "COMPLETED" if state.remaining_players_count <= 0 else "WAITING"

    await manager.broadcast("PLAYER_UNSOLD", {"player_id": str(player.id)})
    if state.status == "COMPLETED":
        leaderboard = await get_leaderboard(session)
        await manager.broadcast("AUCTION_COMPLETED", {
            "winner": leaderboard[0] if leaderboard else None
        })
    return state


async def recompute_team_totals(session: AsyncSession, reset_purse: bool = False):
    """Recount each team's squad size and points from its players.

    With reset_purse, purse_balance goes back to the team's starting purse
    (its purse after retentions, or the default purse if it has none).
    """
    teams = (await session.execute(select(Team))).scalars().all()
    rows = await session.execute(
        select(Player.team_id, func.count(Player.id), func.coalesce(func.sum(Player.points), 0))
        .where(Player.is_sold == True, Player.team_id.is_not(None))  # noqa: E712
        .group_by(Player.team_id)
    )
    totals = {team_id: (count, points) for team_id, count, points in rows.all()}
    for team in teams:
        count, points = totals.get(team.id, (0, 0))
        team.players_count = count
        team.total_points = int(points)
        if reset_purse:
            team.purse_balance = team.starting_purse if team.starting_purse is not None else DEFAULT_PURSE


async def get_leaderboard(session: AsyncSession):
    # This corresponds to the DENSE_RANK logic, implemented in Python or raw SQL
    # SQLAlchemy way:
    query = select(Team).order_by(desc(Team.total_points), desc(Team.purse_balance))
    result = await session.execute(query)
    teams = result.scalars().all()
    
    leaderboard = []
    rank = 1
    for team in teams:
        leaderboard.append({
            "rank": rank,
            "id": str(team.id),
            "name": team.name,
            "code": team.code,
            "logo_url": team.logo_url,
            "color": team.color,
            "primary_color": team.primary_color,
            "secondary_color": team.secondary_color,
            "total_points": team.total_points,
            "purse_balance": float(team.purse_balance),
            "starting_purse": float(team.starting_purse) if team.starting_purse is not None else float(DEFAULT_PURSE),
            "players_count": team.players_count
        })
        rank += 1
    return leaderboard

async def reset_auction_logic(session: AsyncSession, mode: Optional[str] = None):
    """Start the auction again, in MINI or MEGA mode (default: keep the current mode).

    MINI: retained players go back to their 2027 teams at no price; everyone
          else returns to the pool; teams get their post-retention purse.
    MEGA: every player, retained ones included, goes into the pool and every
          team starts with DEFAULT_PURSE and an empty squad.
    """
    if mode is not None and mode not in MODES:
        raise ValueError(f"Unknown mode {mode!r}; use one of {', '.join(MODES)}")

    async with session.begin():
        state = (
            await session.execute(select(AuctionState).where(AuctionState.id == 1).with_for_update())
        ).scalar_one_or_none()
        mode = mode or (state.mode if state and state.mode else MODE_MINI)

        layout = "mini" if mode == MODE_MINI else "mega"
        # Active set layout and base price come from the chosen mode (fall back to current values)
        await session.execute(
            update(Player).values(
                set_number=func.coalesce(getattr(Player, f"{layout}_set_number"), Player.set_number),
                set_name=func.coalesce(getattr(Player, f"{layout}_set_name"), Player.set_name),
                base_price=func.coalesce(getattr(Player, f"{layout}_base_price"), Player.base_price),
                is_unsold=False,
                sold_price=None,
                # A fresh random draw for the order inside each set, as at a real auction
                lot_order=cast(func.random() * 1_000_000, Integer),
            )
        )
        if mode == MODE_MINI:
            await session.execute(
                update(Player)
                .where(Player.is_retained == True)  # noqa: E712
                .values(is_sold=True, team_id=Player.original_team_id)
            )
            await session.execute(
                update(Player).where(Player.is_retained == False).values(is_sold=False, team_id=None)  # noqa: E712
            )
            pool_filter = Player.is_retained == False  # noqa: E712
        else:
            await session.execute(update(Player).values(is_sold=False, team_id=None))
            pool_filter = true()

        await session.execute(delete(Bid))
        count = await session.scalar(select(func.count(Player.id)).where(pool_filter))
        await recompute_team_totals(session, reset_purse=mode == MODE_MINI)
        if mode == MODE_MEGA:
            await session.execute(update(Team).values(purse_balance=DEFAULT_PURSE))

        values = dict(
            status="WAITING",
            current_bid=0,
            current_bidder_id=None,
            current_player_id=None,
            remaining_players_count=count,
            version=0,
            mode=mode,
        )
        if state is None:
            session.add(AuctionState(id=1, **values))
        else:
            await session.execute(update(AuctionState).where(AuctionState.id == 1).values(**values))

    await manager.broadcast("AUCTION_RESET", {"mode": mode})
    return True
