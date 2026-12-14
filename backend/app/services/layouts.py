"""Set layouts for the two auction modes.

MINI uses the official IPL 2027 sets from the CSV. MEGA puts all players into
one fresh auction, set out the way the IPL runs a mega auction:

  * M1, M2 - marquee sets of 6: the 12 highest-rated capped players,
  * then capped role sets - BA (batters), AL (all-rounders), WK (wicketkeepers),
    FA (fast bowlers), SP (spinners) - followed by the uncapped ones
    (UBA, UAL, UWK, UFA, USP), round after round:
    BA1 AL1 WK1 FA1 SP1 UBA1 UAL1 UWK1 UFA1 USP1, BA2 AL2 ... until everyone
    has a set. Each set holds up to 8 players, best rated first.

The order inside a set is drawn at random when an auction starts (lot_order).

Retained players never had an official base price, so in MEGA mode they get
one from their rating, within the IPL bands: 75L to 2 Cr for capped players,
30L to 50L for uncapped ones. Shortlisted players keep their real base price.
"""
from app.core.constants import LAKH

MARQUEE_SETS = 2
SET_SIZE_MARQUEE = 6
SET_SIZE = 8

# (code, set name, test) in the order the sets are called within a round
CATEGORIES = [
    ("BA", "Batters", lambda p: p["role"] == "Batter"),
    ("AL", "All-rounders", lambda p: p["role"] == "All-rounder"),
    ("WK", "Wicketkeepers", lambda p: p["role"] == "Wicketkeeper"),
    ("FA", "Fast Bowlers", lambda p: p["role"] not in ("Batter", "All-rounder", "Wicketkeeper") and not is_spinner(p)),
    ("SP", "Spinners", lambda p: p["role"] not in ("Batter", "All-rounder", "Wicketkeeper") and is_spinner(p)),
]


def is_capped(p) -> bool:
    """Associate-nation players are auctioned with the uncapped sets, as on the official list."""
    return (p.get("capped") or "").strip().lower() == "capped"


def is_spinner(p) -> bool:
    return (p.get("bowling") or "").strip().lower() == "spin"


def bowling_style(row) -> str:
    """Pace or Spin for a bowler on the official list (a CSV row), from his set code: FA/UFA or SP/USP."""
    if row["role"].strip() != "Bowler":
        return ""
    return "Spin" if row["set_code"].strip().rstrip("0123456789").endswith("SP") else "Pace"


def estimated_base_price(points: int, capped: bool) -> int:
    """Base price in rupees for a player without an official one, from his rating."""
    if not capped:
        lakhs = 50 if points >= 72 else 40 if points >= 66 else 30
    elif points >= 88:
        lakhs = 200
    elif points >= 84:
        lakhs = 150
    elif points >= 80:
        lakhs = 100
    else:
        lakhs = 75
    return lakhs * LAKH


def mega_layout(players):
    """Assign mega_set_number / mega_set_name / mega_base_price to each player dict.

    Each dict needs: name, role, points, base_price (rupees), is_retained,
    capped ("Capped" / "Uncapped" / "Associate") and, for bowlers,
    bowling ("Pace" / "Spin").
    """
    for p in players:
        p["mega_base_price"] = (
            estimated_base_price(p["points"], is_capped(p)) if p["is_retained"] else p["base_price"]
        )

    ranked = sorted(players, key=lambda p: (-p["points"], -p["mega_base_price"], p["name"]))
    marquee = [p for p in ranked if is_capped(p)][: MARQUEE_SETS * SET_SIZE_MARQUEE]
    set_number = 0
    for i in range(MARQUEE_SETS):
        set_number += 1
        for p in marquee[i * SET_SIZE_MARQUEE:(i + 1) * SET_SIZE_MARQUEE]:
            p["mega_set_number"] = set_number
            p["mega_set_name"] = f"M{i + 1} · Marquee"

    in_marquee = {id(p) for p in marquee}
    rest = [p for p in ranked if id(p) not in in_marquee]
    groups = []  # (code, set name, [chunk, chunk, ...]) in calling order
    for capped in (True, False):
        for code, label, test in CATEGORIES:
            members = [p for p in rest if is_capped(p) == capped and test(p)]
            groups.append((
                code if capped else "U" + code,
                f"{'Capped' if capped else 'Uncapped'} {label}",
                [members[i:i + SET_SIZE] for i in range(0, len(members), SET_SIZE)],
            ))

    for round_no in range(max(len(chunks) for _, _, chunks in groups)):
        for code, label, chunks in groups:
            if round_no >= len(chunks):
                continue
            set_number += 1
            for p in chunks[round_no]:
                p["mega_set_number"] = set_number
                p["mega_set_name"] = f"{code}{round_no + 1} · {label}"
    return players
