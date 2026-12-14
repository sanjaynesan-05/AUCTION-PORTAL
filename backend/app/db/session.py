from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession
from sqlalchemy.orm import sessionmaker, DeclarativeBase
from typing import AsyncGenerator
import os
from urllib.parse import parse_qsl, urlencode
from dotenv import load_dotenv

load_dotenv()

DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise ValueError("DATABASE_URL is not set")

def _normalize_url(url: str) -> str:
    """Accept the libpq-style URL Neon's console gives and make it asyncpg-ready.

    asyncpg rejects `sslmode` and `channel_binding` query params, so map
    `sslmode=...` to asyncpg's `ssl=...` and drop `channel_binding`.
    """
    url = url.strip().strip('"').strip("'")
    if url.startswith("postgres://"):
        url = "postgresql://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        url = url.replace("postgresql://", "postgresql+asyncpg://", 1)
    if url.startswith("postgresql+asyncpg://") and "?" in url:
        base, query = url.split("?", 1)
        params = parse_qsl(query, keep_blank_values=True)
        fixed = []
        for key, value in params:
            if key == "channel_binding":
                continue
            if key == "sslmode":
                key = "ssl"
            fixed.append((key, value))
        url = base + ("?" + urlencode(fixed) if fixed else "")
    return url

DATABASE_URL = _normalize_url(DATABASE_URL)

# Neon closes idle connections (its compute sleeps after a few quiet minutes), so check each
# pooled connection before use and replace old ones, instead of failing the next request.
engine = create_async_engine(DATABASE_URL, echo=False, pool_pre_ping=True, pool_recycle=240)

async_session_maker = sessionmaker(
    engine, class_=AsyncSession, expire_on_commit=False
)

class Base(DeclarativeBase):
    pass

async def get_db() -> AsyncGenerator[AsyncSession, None]:
    async with async_session_maker() as session:
        yield session
