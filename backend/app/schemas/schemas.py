from pydantic import BaseModel, Field
from typing import Optional, List
from uuid import UUID
from datetime import datetime
from app.core.constants import DEFAULT_PURSE, DEFAULT_BASE_PRICE

# All money fields are in rupees.

class TeamBase(BaseModel):
    name: str
    code: str
    purse_balance: float = DEFAULT_PURSE
    total_points: int = 0
    players_count: int = 0

class TeamCreate(TeamBase):
    pass

class TeamResponse(TeamBase):
    id: UUID
    starting_purse: Optional[float] = None
    class Config:
        from_attributes = True

class PlayerBase(BaseModel):
    name: str
    role: str
    nationality: str = "India"
    age: Optional[int] = None
    image: Optional[str] = None
    set_number: int = 1
    set_name: str = "Marquee Players"
    base_price: float = DEFAULT_BASE_PRICE
    sold_price: Optional[float] = None

class PlayerCreate(PlayerBase):
    points: int = 0

class PlayerUpdate(BaseModel):
    name: Optional[str] = None
    role: Optional[str] = None
    nationality: Optional[str] = None
    age: Optional[int] = None
    image: Optional[str] = None
    set_number: Optional[int] = None
    set_name: Optional[str] = None
    base_price: Optional[float] = Field(default=None, gt=0)
    points: Optional[int] = None

class PlayerResponse(PlayerBase):
    id: UUID
    is_sold: bool = False
    is_unsold: bool = False
    is_retained: bool = False
    original_team_id: Optional[UUID] = None
    mini_set_number: Optional[int] = None
    mini_set_name: Optional[str] = None
    mini_base_price: Optional[float] = None
    mega_set_number: Optional[int] = None
    mega_set_name: Optional[str] = None
    mega_base_price: Optional[float] = None
    team_id: Optional[UUID] = None
    points: int = 0
    class Config:
        from_attributes = True

class BidBase(BaseModel):
    amount: float

class BidResponse(BidBase):
    id: UUID
    player_id: UUID
    team_id: UUID
    timestamp: datetime
    class Config:
        from_attributes = True

class ResetRequest(BaseModel):
    # MINI or MEGA; omitted = keep the current mode
    mode: Optional[str] = None

class AuctionStateResponse(BaseModel):
    status: str
    current_player_id: Optional[UUID]
    current_bid: float
    current_bidder_id: Optional[UUID]
    remaining_players_count: int
    version: int
    mode: str = "MINI"
    class Config:
        from_attributes = True

class BidRequest(BaseModel):
    team_id: Optional[UUID] = None
    amount: float

class SaleRequest(BaseModel):
    player_id: Optional[UUID] = None
    team_id: Optional[UUID] = None
    amount: Optional[float] = Field(default=None, gt=0)

class UnsoldRequest(BaseModel):
    player_id: Optional[UUID] = None
