"""Shared auction constants.

All money in the backend (DB columns, API payloads, WebSocket events) is in
whole Indian Rupees. The frontend converts to lakhs only for display.
"""

LAKH = 100_000
CRORE = 10_000_000

# Starting purse for every team: ₹120 Cr
DEFAULT_PURSE = 120 * CRORE

# Default base price for a player: ₹20 L
DEFAULT_BASE_PRICE = 20 * LAKH

MAX_SQUAD_SIZE = 25
