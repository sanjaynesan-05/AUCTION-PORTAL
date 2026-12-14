"""
Load the IPL 2027 auction player pool into the database.

Source: backend/data/ipl_2027_players.csv — 167 players picked from the official
282-player shortlist for the IPL 2027 mini auction (16 Dec 2026, Goa):
  * every capped player except the few aged 39+,
  * the associate-nation keeper Andries Gous,
  * the top uncapped tiers (auction sets 6-17),
  * a handful of proven IPL names from the later uncapped sets.
Set numbers/codes, base prices and ages follow the official list.
`points` is an ESTIMATED 0-100 rating (capped status + base-price tier + IPL
track record), not an official figure.

Retained players: backend/data/ipl_2027_retained.csv — the 184 players the 10
franchises kept for IPL 2027 (retention lists of Nov 2026). They go straight
into their team's squad and are never auctioned. Roles, nationalities and
ratings in that file are filled in by hand (the sources list names only), and
the sources give no per-player retention price, so retained players carry no
price. Each team instead starts with its real remaining purse from
backend/data/ipl_2027_team_purses.csv.

Both auction modes are stored on every player (see app/services/layouts.py):
MINI is the real 2027 layout above; MEGA puts all players, retained ones
included, into one fresh auction laid out like an IPL mega auction (marquee
sets, then capped and uncapped role sets). The retained CSV says who is capped
and, for bowlers, pace or spin. The database starts in MINI mode; the admin
switches with Settings -> New auction.

What it does (one transaction):
  1. deletes all bids and players,
  2. inserts the retained players into their teams,
  3. sets each team's starting purse (after retentions) and squad totals,
  4. resets the auction state,
  5. inserts the auction pool from the CSV.

Run from the backend folder:  python seed_players.py
"""
import asyncio
import csv
import json
import os
import random
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from sqlalchemy import delete, select, update

from app.core.constants import DEFAULT_PURSE, LAKH, MODE_MINI
from app.services.layouts import bowling_style, mega_layout
from app.db.session import async_session_maker
from app.models.all_models import AuctionState, Bid, Player, Team

DATA_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "data")
CSV_PATH = os.path.join(DATA_DIR, "ipl_2027_players.csv")
RETAINED_PATH = os.path.join(DATA_DIR, "ipl_2027_retained.csv")
PURSES_PATH = os.path.join(DATA_DIR, "ipl_2027_team_purses.csv")
# Written by fetch_player_images.py: name -> {"file": "/players/<slug>.jpg", ...}
IMAGES_PATH = os.path.join(DATA_DIR, "player_images.json")


def load_images():
    if not os.path.exists(IMAGES_PATH):
        return {}
    with open(IMAGES_PATH, encoding="utf-8") as fh:
        return {name: entry.get("file") for name, entry in json.load(fh).items() if entry.get("file")}


def read_csv(path):
    with open(path, newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


def load_players():
    players = []
    for row in read_csv(CSV_PATH):
        players.append(
            {
                "name": row["name"].strip(),
                "role": row["role"].strip(),
                "nationality": row["nationality"].strip(),
                "age": int(row["age"]) if row["age"] else None,
                "points": int(row["points"]),
                "set_number": int(row["set_number"]),
                "set_name": row["set_name"].strip(),
                "base_price": int(row["base_price_lakhs"]) * LAKH,
                "capped": row["capped"].strip(),
                "bowling": bowling_style(row),
            }
        )
    return players


async def seed_players():
    players = load_players()
    retained = read_csv(RETAINED_PATH)
    purses = {row["team_code"]: int(row["remaining_purse_lakhs"]) * LAKH for row in read_csv(PURSES_PATH)}

    async with async_session_maker() as session:
        async with session.begin():
            teams = {t.code: t for t in (await session.execute(select(Team))).scalars()}
            missing = {row["team_code"] for row in retained} - set(teams)
            if missing:
                raise SystemExit(f"Teams missing in the database: {sorted(missing)}. Run seed_teams.py first.")

            # The auction state points at a player, so clear that first
            state = (await session.execute(select(AuctionState).where(AuctionState.id == 1))).scalar_one_or_none()
            if state is None:
                session.add(AuctionState(id=1, status="WAITING", remaining_players_count=len(players)))
            else:
                await session.execute(
                    update(AuctionState)
                    .where(AuctionState.id == 1)
                    .values(
                        status="WAITING",
                        current_bid=0,
                        current_bidder_id=None,
                        current_player_id=None,
                        remaining_players_count=len(players),
                        version=(state.version or 0) + 1,
                        mode=MODE_MINI,
                    )
                )

            await session.execute(delete(Bid))
            await session.execute(delete(Player))

            # Everyone in one list so the MEGA layout can rank them together
            everyone = [dict(p, is_retained=False, team=None) for p in players]
            for row in retained:
                everyone.append({
                    "name": row["name"].strip(),
                    "role": row["role"].strip(),
                    "nationality": row["nationality"].strip(),
                    "age": None,
                    "points": int(row["points"]),
                    "set_number": 0,
                    "set_name": f"Retained · {row['team_code']}",
                    "base_price": 0,
                    "is_retained": True,
                    "capped": row["capped"].strip(),
                    "bowling": row["bowling"].strip(),
                    "team": teams[row["team_code"]],
                })
            mega_layout(everyone)

            images = load_images()
            squad = Counter()
            points = Counter()
            for p in everyone:
                team = p.pop("team")
                p.pop("capped")
                p.pop("bowling")
                fields = dict(
                    p,
                    image=images.get(p["name"]),
                    mini_set_number=p["set_number"],
                    mini_set_name=p["set_name"],
                    mini_base_price=p["base_price"],
                    lot_order=random.randrange(1_000_000),  # random draw within each set
                )
                if team is not None:
                    fields.update(is_sold=True, team_id=team.id, original_team_id=team.id, sold_price=None)
                    squad[team.code] += 1
                    points[team.code] += p["points"]
                session.add(Player(**fields))

            for code, team in teams.items():
                team.starting_purse = purses.get(code, DEFAULT_PURSE)
                team.purse_balance = team.starting_purse
                team.players_count = squad[code]
                team.total_points = points[code]


    print(f"Retained: {len(retained)} players kept by {len(squad)} teams.")
    for code in sorted(teams):
        print(f"  {code:<5} {squad[code]:>2} retained · purse Rs {purses.get(code, DEFAULT_PURSE) / 10_000_000:.2f} Cr")
    sets = Counter((p["set_number"], p["set_name"]) for p in players)
    print(f"Auction pool: {len(players)} players in {len(sets)} sets.")
    print(f"Photos: {sum(1 for p in everyone if images.get(p['name']))} of {len(everyone)} players "
          "(fetch more with fetch_player_images.py).")


if __name__ == "__main__":
    from app.core.console import utf8_output

    utf8_output()
    asyncio.run(seed_players())
