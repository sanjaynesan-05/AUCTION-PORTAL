"""Create the 10 IPL teams (from ipl_auction_dataset.json) if they don't exist yet.

Safe to re-run: teams that already exist (matched by code) are left alone.
Run from the backend folder:  python seed_teams.py
"""
import asyncio
import json
import os

from sqlalchemy import select

from app.core.constants import DEFAULT_PURSE
from app.db.session import async_session_maker
from app.models.all_models import Team

JSON_PATH = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ipl_auction_dataset.json")


async def seed_teams():
    with open(JSON_PATH, "r", encoding="utf-8") as f:
        data = json.load(f)

    async with async_session_maker() as session:
        async with session.begin():
            existing = set((await session.execute(select(Team.code))).scalars())
            added = 0
            for team_data in data["teams"]:
                if team_data["code"] in existing:
                    continue
                session.add(
                    Team(
                        name=team_data["name"],
                        code=team_data["code"],
                        logo_url=team_data.get("logo_url"),
                        color=team_data.get("color"),
                        primary_color=team_data.get("primary_color"),
                        secondary_color=team_data.get("secondary_color"),
                        purse_balance=DEFAULT_PURSE,  # every team starts with the same purse
                    )
                )
                added += 1
    print(f"Teams: {added} added, {len(existing)} already present.")


if __name__ == "__main__":
    from app.core.console import utf8_output

    utf8_output()
    asyncio.run(seed_teams())
