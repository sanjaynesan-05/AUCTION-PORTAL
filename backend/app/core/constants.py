"""Shared auction constants.

All money in the backend (DB columns, API payloads, WebSocket events) is in
whole Indian Rupees. The frontend converts to lakhs only for display.
"""

LAKH = 100_000
CRORE = 10_000_000

# Starting purse for every team
DEFAULT_PURSE = 130 * CRORE  # IPL 2027 team purse

# Default base price for a player: ₹20 L
DEFAULT_BASE_PRICE = 20 * LAKH

MAX_SQUAD_SIZE = 25
MIN_SQUAD_SIZE = 18
MAX_OVERSEAS = 8

# Auction modes (see app/services/layouts.py)
MODE_MINI = "MINI"  # real IPL 2027 mini auction: retained squads + real remaining purses
MODE_MEGA = "MEGA"  # fresh mega auction: everyone in the pool, full purse for all
MODES = (MODE_MINI, MODE_MEGA)
