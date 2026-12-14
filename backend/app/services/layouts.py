"""Set layouts for the two auction modes.

MINI uses the official IPL 2027 sets from the CSV. MEGA puts all players into
one fresh auction, ordered like a real mega auction:

  * M1, M2 - marquee sets: the 20 highest-rated players, 10 per set,
  * then role sets of 8 by rating, taken in rounds
    (BA1, AL1, WK1, BO1, BA2, AL2, ...), best players first.

Retained players never had an official base price, so in MEGA mode they get
one from their rating (an estimate). Shortlisted players keep their real base
price.
"""
from app.core.constants import LAKH

MARQUEE_SETS = 2
SET_SIZE_MARQUEE = 10
SET_SIZE = 8

ROLE_GROUPS = [
    ("BA", "Batters", {"Batter"}),
    ("AL", "All-rounders", {"All-rounder"}),
    ("WK", "Wicketkeepers", {"Wicketkeeper"}),
    ("BO", "Bowlers", {"Bowler"}),
]


def estimated_base_price(points: int) -> int:
    """Base price in rupees for a player without an official one, from his rating."""
    if points >= 88:
        lakhs = 200
    elif points >= 84:
        lakhs = 150
    elif points >= 80:
        lakhs = 100
    elif points >= 76:
        lakhs = 75
    elif points >= 70:
        lakhs = 50
    elif points >= 64:
        lakhs = 40
    else:
        lakhs = 30
    return lakhs * LAKH


def mega_layout(players):
    """Assign mega_set_number / mega_set_name / mega_base_price to each player dict.

    Each dict needs: name, role, points, base_price (rupees) and is_retained.
    """
    for p in players:
        p["mega_base_price"] = estimated_base_price(p["points"]) if p["is_retained"] else p["base_price"]

    ranked = sorted(players, key=lambda p: (-p["points"], -p["mega_base_price"], p["name"]))
    marquee_count = MARQUEE_SETS * SET_SIZE_MARQUEE
    set_number = 0
    for i in range(MARQUEE_SETS):
        set_number += 1
        for p in ranked[i * SET_SIZE_MARQUEE:(i + 1) * SET_SIZE_MARQUEE]:
            p["mega_set_number"] = set_number
            p["mega_set_name"] = f"M{i + 1} · Marquee"

    rest = ranked[marquee_count:]
    chunks = []
    for code, label, roles in ROLE_GROUPS:
        group = [p for p in rest if p["role"] in roles]
        chunks.append([(code, label, group[i:i + SET_SIZE]) for i in range(0, len(group), SET_SIZE)])
    # anything with an unexpected role goes in the bowlers' rounds
    leftovers = [p for p in rest if not any(p["role"] in roles for _, _, roles in ROLE_GROUPS)]
    if leftovers:
        chunks[-1].extend(("BO", "Bowlers", leftovers[i:i + SET_SIZE]) for i in range(0, len(leftovers), SET_SIZE))

    for round_no in range(max(len(c) for c in chunks)):
        for group_chunks in chunks:
            if round_no >= len(group_chunks):
                continue
            code, label, members = group_chunks[round_no]
            set_number += 1
            for p in members:
                p["mega_set_number"] = set_number
                p["mega_set_name"] = f"{code}{round_no + 1} · {label}"
    return players
