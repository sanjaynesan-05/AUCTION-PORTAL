from sqlalchemy import (
    Column,
    Integer,
    String,
    Boolean,
    ForeignKey,
    Numeric,
    DateTime,
    Enum,
    CheckConstraint,
    Index,
    func
)
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
import uuid
from app.db.session import Base
from app.core.constants import DEFAULT_PURSE, DEFAULT_BASE_PRICE, MAX_SQUAD_SIZE

class Team(Base):
    __tablename__ = "teams"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, unique=True, index=True)
    code = Column(String(10), unique=True, index=True) 
    logo_url = Column(String, nullable=True)
    color = Column(String, nullable=True)
    primary_color = Column(String, nullable=True)
    secondary_color = Column(String, nullable=True)
    
    # Financials
    purse_balance = Column(Numeric(12, 2), default=DEFAULT_PURSE) # in rupees
    # Purse the team enters the auction with (after retentions); reset restores it
    starting_purse = Column(Numeric(12, 2), nullable=True)
    
    # Gamification
    total_points = Column(Integer, default=0)
    players_count = Column(Integer, default=0)
    
    # Relations
    players = relationship("Player", back_populates="team", foreign_keys="Player.team_id")
    
    # Precise Optimization & Constraints
    __table_args__ = (
        CheckConstraint("purse_balance >= 0", name="check_purse_non_negative"),
        CheckConstraint(f"players_count <= {MAX_SQUAD_SIZE}", name="check_squad_limit"),
        # Index for Lightning Fast Leaderboard
        Index("idx_team_rank", total_points.desc(), purse_balance.desc()),
    )

class Player(Base):
    __tablename__ = "players"
    
    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    name = Column(String, index=True)
    role = Column(String)
    nationality = Column(String, default="India")
    age = Column(Integer, nullable=True)
    image = Column(String, nullable=True)
    points = Column(Integer, default=0)
    set_number = Column(Integer, default=1)
    set_name = Column(String, default="Marquee Players")
    base_price = Column(Numeric(12, 2), default=DEFAULT_BASE_PRICE) # ₹20 L, in rupees
    sold_price = Column(Numeric(12, 2), nullable=True)
    
    is_sold = Column(Boolean, default=False)
    # Went under the hammer with no buyer. Re-selecting the player clears it
    # (an accelerated round); reset clears it for everyone.
    is_unsold = Column(Boolean, default=False, server_default="false", nullable=False)
    # Kept by a team before the auction: already in its squad, never auctioned, kept on reset
    is_retained = Column(Boolean, default=False, server_default="false", nullable=False)
    # The team that retained him for IPL 2027 (he returns there in MINI mode)
    original_team_id = Column(UUID(as_uuid=True), ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)

    # Set layout for each auction mode; reset copies one into set_number/set_name/base_price
    mini_set_number = Column(Integer, nullable=True)
    mini_set_name = Column(String, nullable=True)
    mini_base_price = Column(Numeric(12, 2), nullable=True)
    mega_set_number = Column(Integer, nullable=True)
    mega_set_name = Column(String, nullable=True)
    mega_base_price = Column(Numeric(12, 2), nullable=True)
    # Random draw that orders players inside a set; reshuffled whenever an auction starts
    lot_order = Column(Integer, nullable=True)
    
    # Relations (Safe Delete)
    team_id = Column(UUID(as_uuid=True), ForeignKey("teams.id", ondelete="SET NULL"), nullable=True)
    team = relationship("Team", back_populates="players", foreign_keys=[team_id])

    # Created by the initial migration; unsold-player lookups filter on it
    __table_args__ = (
        Index("idx_players_is_sold", "is_sold"),
    )

class Bid(Base):
    __tablename__ = "bids"

    id = Column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    player_id = Column(UUID(as_uuid=True), ForeignKey("players.id", ondelete="CASCADE"))
    team_id = Column(UUID(as_uuid=True), ForeignKey("teams.id", ondelete="CASCADE"))
    amount = Column(Numeric(12, 2))  # rupees
    timestamp = Column(DateTime(timezone=True), server_default=func.now())

    # Optimization
    __table_args__ = (
        Index("idx_bids_player_id", "player_id"),
        Index("idx_bids_timestamp", "timestamp"),
    )

class AuctionState(Base):
    __tablename__ = "auction_state"
    
    id = Column(Integer, primary_key=True) # Always 1
    
    status = Column(String, default='WAITING') # WAITING, ACTIVE, PAUSED, COMPLETED
    current_player_id = Column(UUID(as_uuid=True), ForeignKey("players.id"), nullable=True)
    current_bid = Column(Numeric(12, 2), default=0)
    current_bidder_id = Column(UUID(as_uuid=True), ForeignKey("teams.id"), nullable=True)
    
    # Optimization
    remaining_players_count = Column(Integer, default=0) 
    
    # Concurrency Tracking
    version = Column(Integer, default=0) 

    # MINI (real 2027 retained squads) or MEGA (fresh auction for everyone)
    mode = Column(String, default="MINI", server_default="MINI", nullable=False)
