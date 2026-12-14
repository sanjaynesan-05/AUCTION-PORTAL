"""Write the player list for the browser simulator (src/sim/players2027.json).

The simulator runs entirely in the browser and never touches the database, so
it ships its own copy of the data: the same three CSVs the seed uses, with
both auction layouts (MINI and MEGA) worked out by app/services/layouts.py.

Run from the backend folder after changing the CSVs:  python export_sim_data.py
"""
import csv
import json
import os

from app.services.layouts import bowling_style, mega_layout

HERE = os.path.dirname(os.path.abspath(__file__))
DATA = os.path.join(HERE, "data")
OUT = os.path.join(HERE, "..", "src", "sim", "players2027.json")


def read(name):
    with open(os.path.join(DATA, name), encoding="utf-8") as f:
        return list(csv.DictReader(f))


def main():
    with open(os.path.join(HERE, "ipl_auction_dataset.json"), encoding="utf-8") as f:
        team_meta = {t["code"]: t for t in json.load(f)["teams"]}
    purses = {r["team_code"]: int(r["remaining_purse_lakhs"]) for r in read("ipl_2027_team_purses.csv")}

    everyone = []
    for r in read("ipl_2027_players.csv"):
        everyone.append({
            "name": r["name"], "role": r["role"], "nationality": r["nationality"],
            "age": int(r["age"]) if r["age"] else None, "points": int(r["points"]),
            "base_price": int(r["base_price_lakhs"]), "is_retained": False, "retainedBy": None,
            "capped": r["capped"], "bowling": bowling_style(r),
            "mini": {"set": int(r["set_number"]), "setName": r["set_name"], "base": int(r["base_price_lakhs"])},
        })
    for r in read("ipl_2027_retained.csv"):
        everyone.append({
            "name": r["name"].strip(), "role": r["role"].strip(), "nationality": r["nationality"].strip(),
            "age": None, "points": int(r["points"]), "base_price": 0, "is_retained": True,
            "capped": r["capped"], "bowling": r["bowling"],
            "retainedBy": r["team_code"],
            "mini": {"set": 0, "setName": f"Retained · {r['team_code']}", "base": 0},
        })
    # mega_layout works in rupees; here everything is lakhs, so scale in and out
    for p in everyone:
        p["base_price"] *= 100_000
    mega_layout(everyone)

    # Local photos found by fetch_player_images.py (public/players/...), if any
    images_path = os.path.join(DATA, "player_images.json")
    images = {}
    if os.path.exists(images_path):
        with open(images_path, encoding="utf-8") as f:
            images = {name: e["file"] for name, e in json.load(f).items() if e.get("file")}

    players = []
    for i, p in enumerate(everyone):
        players.append({
            "id": f"p{i + 1}",
            "name": p["name"],
            "role": p["role"],
            "nationality": p["nationality"],
            "overseas": p["nationality"].lower() != "india",
            "age": p["age"],
            "rating": p["points"],
            "retainedBy": p["retainedBy"],
            "mini": p["mini"],
            "mega": {"set": p["mega_set_number"], "setName": p["mega_set_name"],
                     "base": int(p["mega_base_price"]) // 100_000},
            "image": images.get(p["name"]),
        })
    teams = [
        {"code": code, "name": team_meta[code]["name"], "color": team_meta[code].get("primary_color") or team_meta[code].get("color") or "#64748b",
         "logo": team_meta[code].get("logo_url") or "", "miniPurse": purses[code]}
        for code in ["CSK", "MI", "RCB", "KKR", "SRH", "DC", "PBKS", "RR", "GT", "LSG"]
    ]
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        json.dump({"players": players, "teams": teams}, f, ensure_ascii=False, separators=(",", ":"))
    print(f"Wrote {len(players)} players and {len(teams)} teams to {os.path.normpath(OUT)}")


if __name__ == "__main__":
    from app.core.console import utf8_output

    utf8_output()
    main()
