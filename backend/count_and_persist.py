import asyncio
from sqlalchemy import select, func, update
from app.models.all_models import Player, Team
from app.db.session import async_session_maker
from app.core.constants import DEFAULT_PURSE, CRORE
import sys
import os

# Fix for Windows Asyncio Loop
import platform
if platform.system() == 'Windows':
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())

async def count_and_persist():
    async with async_session_maker() as session:
        # 1. Count Players
        count = await session.scalar(select(func.count(Player.id)))
        
        # 2. List Players (briefly)
        result = await session.execute(select(Player.name).order_by(Player.name).limit(10))
        names = [row[0] for row in result.all()]
        
        # 3. Reset Team Purses to the standard starting purse
        await session.execute(update(Team).values(purse_balance=DEFAULT_PURSE))
        await session.commit()
        
        print(f"Total Players in Database: {count}")
        print(f"Sample Players: {', '.join(names)}...")
        print(f"Successfully updated all team purses to ₹{DEFAULT_PURSE // CRORE} Crore.")

if __name__ == "__main__":
    # Ensure backend path is in sys.path
    sys.path.append(os.path.join(os.getcwd(), "backend"))
    asyncio.run(count_and_persist())
