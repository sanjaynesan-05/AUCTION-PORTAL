"""
Find player photos on Wikipedia / Wikimedia Commons by name and cache them locally.

Only freely licensed images are used (Wikipedia's lead image, or the Wikidata
"image" property), and each one's author and licence are recorded. Photos are
saved to public/players/ so the auction works without internet on the local
Wi-Fi; Vite serves them at /players/<file>.

Matching is strict, because a loose "<name> cricketer" search returns the wrong
people (e.g. Virat Kohli for an uncapped player). An article is accepted only if
  * its short description says "cricketer",
  * its title (minus "(cricketer)" etc.) matches the name; word order, initials
    and extra middle names may differ,
  * the nationality in the description agrees with ours, and
  * the "born YYYY" in the description agrees with the player's age, when known.

Results go to backend/data/player_images.json (name -> file, article, licence).
seed_players.py reads it, so photos survive a reseed.

Your own photos: put them in public/players/manual/ named after the player,
e.g. "Badal Rawat.jpg" (.jpg/.jpeg/.png/.webp). They always win over Wikipedia.
Wrong match: edit the player's manifest entry to  "file": null, "locked": true
and the script will leave that player alone.

Run from the backend folder:
  python fetch_player_images.py            look up players not tried yet, download photos
  python fetch_player_images.py --refresh  look everyone up again (manual and locked entries kept)
  python fetch_player_images.py --apply    then also write the photo paths into the database
                                           (no reseed: bids, sales and purses are untouched)
  python fetch_player_images.py --apply-only   only update the database from the manifest
"""
import argparse
import asyncio
import csv
import json
import os
import re
import sys
import time
import unicodedata
from datetime import date

import requests

BACKEND = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(BACKEND)
DATA_DIR = os.path.join(BACKEND, "data")
MANIFEST_PATH = os.path.join(DATA_DIR, "player_images.json")
PHOTO_DIR = os.path.join(ROOT, "public", "players")
MANUAL_DIR = os.path.join(PHOTO_DIR, "manual")
URL_PREFIX = "/players/"

WIKI_API = "https://en.wikipedia.org/w/api.php"
WIKIDATA_API = "https://www.wikidata.org/w/api.php"
HEADERS = {"User-Agent": "IPLAuctionPortal/1.0 (local offline photo cache; python-requests)"}
THUMB_WIDTH = 640
IMAGE_EXTS = (".jpg", ".jpeg", ".png", ".webp")
# Ages in the player list are as of the auction (Dec 2026)
AGE_REFERENCE_YEAR = 2026

# Words a Wikipedia short description uses for each nationality in our data
DEMONYMS = {
    "India": ["indian"],
    "Australia": ["australian"],
    "England": ["english", "british"],
    "New Zealand": ["new zealand"],
    "South Africa": ["south african"],
    "Sri Lanka": ["sri lankan"],
    "Afghanistan": ["afghan", "afghanistani"],
    "West Indies": ["west indian", "jamaican", "trinidadian", "barbadian", "guyanese", "antiguan",
                    "kittitian", "vincentian", "grenadian", "dominican", "saint lucian", "bajan"],
    "Zimbabwe": ["zimbabwean"],
    "USA": ["american", "united states"],
}
ALL_DEMONYMS = sorted({d for ds in DEMONYMS.values() for d in ds} |
                      {"pakistani", "bangladeshi", "irish", "scottish", "dutch", "nepali", "nepalese",
                       "emirati", "omani", "namibian", "canadian", "welsh", "kenyan", "ugandan"},
                      key=len, reverse=True)


# ---------------------------------------------------------------- HTTP helpers

_session = requests.Session()
_session.headers.update(HEADERS)
_last_call = 0.0


def api_get(url, params, min_gap=1.0):
    """GET a MediaWiki API with a polite gap between calls and Retry-After on 429."""
    global _last_call
    params = dict(params, format="json", formatversion=2)
    for attempt in range(8):
        wait = _last_call + min_gap - time.monotonic()
        if wait > 0:
            time.sleep(wait)
        _last_call = time.monotonic()
        try:
            r = _session.get(url, params=params, timeout=30)
        except requests.RequestException as exc:
            print(f"    network error ({exc}); retrying", file=sys.stderr)
            time.sleep(5 * (attempt + 1))
            continue
        if r.status_code == 200 and r.text.startswith("{"):
            return r.json()
        retry = int(r.headers.get("retry-after") or 5)
        print(f"    HTTP {r.status_code}; waiting {retry}s", file=sys.stderr)
        time.sleep(retry + attempt * 5)
    raise SystemExit("Wikipedia kept refusing requests; try again later (progress is saved).")


# ---------------------------------------------------------------- matching

def fold(text):
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z ]", " ", text.lower().replace("-", " ").replace(".", " "))


def tokens(text):
    return fold(text).split()


def slugify(name):
    return "-".join(tokens(name)) or "player"


def title_base(title):
    return re.sub(r"\s*\(.*?\)\s*$", "", title)


def names_match(name, title):
    want, have = tokens(name), tokens(title_base(title))
    if not want or not have:
        return False
    if set(want) == set(have):
        return True
    # Every word of our name appears in the title (initials may stand for a word),
    # the surname matches, and at least two full words agree
    if want[-1] not in have:
        return False
    full = [w for w in want if len(w) > 1]
    for w in want:
        if len(w) == 1:
            if not any(h.startswith(w) for h in have):
                return False
        elif w not in have:
            return False
    return len(full) >= 2 or (len(full) == 1 and len(have) <= len(want) + 1)


def nationality_ok(desc, nationality):
    d = fold(desc)
    mentioned = [x for x in ALL_DEMONYMS if re.search(rf"\b{x}\b", d)]
    if not mentioned:
        return True
    return any(x in DEMONYMS.get(nationality, []) for x in mentioned)


def birth_year_ok(desc, age):
    if not age:
        return True
    m = re.search(r"born (\d{4})", desc)
    if not m:
        return True
    expected = AGE_REFERENCE_YEAR - age  # born that year or the one before
    return expected - 2 <= int(m.group(1)) <= expected + 1


def accept(page, player):
    desc = page.get("description") or ""
    if "cricketer" not in desc.lower():
        return False
    if (page.get("pageprops") or {}).get("disambiguation") is not None:
        return False
    return (names_match(player["name"], page["title"])
            and nationality_ok(desc, player["nationality"])
            and birth_year_ok(desc, player["age"]))


PAGE_PROPS = {"prop": "pageimages|description|pageprops", "piprop": "name", "ppprop": "disambiguation|wikibase_item"}


# How Wikipedia disambiguates cricketers' article titles: "X (Indian cricketer)"
TITLE_DEMONYM = {
    "India": "Indian", "Australia": "Australian", "England": "English", "New Zealand": "New Zealand",
    "South Africa": "South African", "Sri Lanka": "Sri Lankan", "Afghanistan": "Afghan",
    "Zimbabwe": "Zimbabwean", "USA": "American",
}


def candidate_titles(player):
    """Likely article titles, most specific first. Checked in batches, so no search is needed."""
    name = player["name"]
    titles = []
    if player["age"]:
        born = AGE_REFERENCE_YEAR - player["age"]
        titles += [f"{name} (cricketer, born {born})", f"{name} (cricketer, born {born - 1})"]
    if player["nationality"] in TITLE_DEMONYM:
        titles.append(f"{name} ({TITLE_DEMONYM[player['nationality']]} cricketer)")
    titles += [f"{name} (cricketer)", name]
    return titles


def lookup_titles(players):
    """Batch-check each player's likely titles (50 per request, redirects followed). Returns name -> page."""
    wanted = [(p, t) for p in players for t in candidate_titles(p)]
    resolved = {}  # requested title -> page
    titles = list(dict.fromkeys(t for _, t in wanted))
    for i in range(0, len(titles), 50):
        chunk = titles[i:i + 50]
        q = api_get(WIKI_API, dict(PAGE_PROPS, action="query", redirects=1, titles="|".join(chunk)))["query"]
        norm = {n["from"]: n["to"] for n in q.get("normalized", [])}
        redir = {n["from"]: n["to"] for n in q.get("redirects", [])}
        pages = {p["title"]: p for p in q.get("pages", [])}
        for t in chunk:
            final = norm.get(t, t)
            final = redir.get(final, final)
            page = pages.get(final)
            if page and not page.get("missing"):
                resolved[t] = page
    found = {}
    for p, t in wanted:
        page = resolved.get(t)
        if p["name"] not in found and page and accept(page, p):
            found[p["name"]] = page
    return found


def lookup_search(player):
    q = api_get(WIKI_API, dict(PAGE_PROPS, action="query", generator="search",
                               gsrsearch=f'{player["name"]} cricketer', gsrlimit=8))
    pages = sorted(q.get("query", {}).get("pages", []), key=lambda p: p.get("index", 99))
    for page in pages:
        if accept(page, player):
            return page
    return None


def wikidata_images(qids):
    """qid -> Commons file name from the Wikidata 'image' (P18) property."""
    out = {}
    qids = sorted(set(qids))
    for i in range(0, len(qids), 50):
        data = api_get(WIKIDATA_API, {"action": "wbgetentities", "ids": "|".join(qids[i:i + 50]), "props": "claims"})
        for qid, ent in (data.get("entities") or {}).items():
            claims = (ent.get("claims") or {}).get("P18") or []
            if claims:
                value = claims[0].get("mainsnak", {}).get("datavalue", {}).get("value")
                if value:
                    out[qid] = value
    return out


def image_infos(files):
    """file name -> {thumb, page, author, license} via the Commons/Wikipedia imageinfo API."""
    out = {}
    files = sorted(set(files))
    for i in range(0, len(files), 50):
        chunk = files[i:i + 50]
        q = api_get(WIKI_API, {"action": "query", "titles": "|".join("File:" + f for f in chunk),
                               "prop": "imageinfo", "iiprop": "url|extmetadata", "iiurlwidth": THUMB_WIDTH})["query"]
        norm = {n["to"]: n["from"] for n in q.get("normalized", [])}
        for page in q.get("pages", []):
            info = (page.get("imageinfo") or [None])[0]
            if not info:
                continue
            meta = info.get("extmetadata") or {}
            title = norm.get(page["title"], page["title"])
            out[title[len("File:"):]] = {
                "thumb": info.get("thumburl") or info.get("url"),
                "page": info.get("descriptionurl"),
                "author": re.sub(r"<[^>]+>", "", (meta.get("Artist") or {}).get("value", "")).strip() or None,
                "license": (meta.get("LicenseShortName") or {}).get("value"),
            }
    return out


# ---------------------------------------------------------------- files

def load_players():
    players = {}
    with open(os.path.join(DATA_DIR, "ipl_2027_players.csv"), newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            players[row["name"].strip()] = {"name": row["name"].strip(), "nationality": row["nationality"].strip(),
                                            "age": int(row["age"]) if row.get("age") else None}
    with open(os.path.join(DATA_DIR, "ipl_2027_retained.csv"), newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            players.setdefault(row["name"].strip(), {"name": row["name"].strip(),
                                                     "nationality": row["nationality"].strip(), "age": None})
    return list(players.values())


def load_manifest():
    if os.path.exists(MANIFEST_PATH):
        with open(MANIFEST_PATH, encoding="utf-8") as fh:
            return json.load(fh)
    return {}


def save_manifest(manifest):
    with open(MANIFEST_PATH, "w", encoding="utf-8") as fh:
        json.dump(dict(sorted(manifest.items())), fh, indent=2, ensure_ascii=False)
        fh.write("\n")


def manual_photos():
    """slug -> file name for photos dropped into public/players/manual/."""
    if not os.path.isdir(MANUAL_DIR):
        return {}
    return {slugify(os.path.splitext(f)[0]): f for f in os.listdir(MANUAL_DIR)
            if f.lower().endswith(IMAGE_EXTS)}


def download(url, slug):
    ext = os.path.splitext(url.split("?")[0])[1].lower()
    ext = ".jpg" if ext == ".jpeg" else ext
    if ext not in IMAGE_EXTS:
        ext = ".jpg"
    for attempt in range(5):
        r = _session.get(url, timeout=60)
        if r.status_code == 200 and r.headers.get("content-type", "").startswith("image/"):
            for old in os.listdir(PHOTO_DIR):  # drop an older photo with another extension
                if os.path.splitext(old)[0] == slug and os.path.isfile(os.path.join(PHOTO_DIR, old)):
                    os.remove(os.path.join(PHOTO_DIR, old))
            with open(os.path.join(PHOTO_DIR, slug + ext), "wb") as fh:
                fh.write(r.content)
            return URL_PREFIX + slug + ext
        time.sleep(int(r.headers.get("retry-after") or 3) + attempt * 3)
    return None


# ---------------------------------------------------------------- main steps

def fetch(refresh):
    os.makedirs(MANUAL_DIR, exist_ok=True)
    players = load_players()
    manifest = load_manifest()
    manual = manual_photos()
    today = date.today().isoformat()

    # 1. Manual photos always win
    for p in players:
        slug = slugify(p["name"])
        if slug in manual:
            manifest[p["name"]] = {"file": URL_PREFIX + "manual/" + manual[slug], "source": "manual", "locked": True}
        elif (manifest.get(p["name"]) or {}).get("source") == "manual":
            manifest.pop(p["name"])  # the manual file was removed

    todo = [p for p in players
            if not (manifest.get(p["name"]) or {}).get("locked")
            and (refresh or p["name"] not in manifest)]
    print(f"{len(players)} players; looking up {len(todo)} on Wikipedia...", flush=True)
    if not todo:
        save_manifest(manifest)  # manual photos may still have changed
        return manifest

    # 2. Find each player's article: likely titles first (batched), then a strict search
    pages = lookup_titles(todo)
    rest = [p for p in todo if p["name"] not in pages]
    print(f"  {len(pages)} found by title; searching for {len(rest)} more...", flush=True)
    for n, p in enumerate(rest, 1):
        page = lookup_search(p)
        if page:
            pages[p["name"]] = page
        if n % 10 == 0:
            print(f"  searched {n}/{len(rest)}", flush=True)

    # 3. Lead image, or the Wikidata image when the article has none
    files = {name: page.get("pageimage") for name, page in pages.items()}
    no_image = {name: (pages[name].get("pageprops") or {}).get("wikibase_item")
                for name, f in files.items() if not f}
    wd = wikidata_images([q for q in no_image.values() if q])
    for name, qid in no_image.items():
        if qid in wd:
            files[name] = wd[qid]
    infos = image_infos([f for f in files.values() if f])

    # 4. Download and record
    for p in todo:
        name = p["name"]
        page = pages.get(name)
        entry = {"file": None, "source": None, "checked": today}
        if page:
            entry["article"] = "https://en.wikipedia.org/wiki/" + page["title"].replace(" ", "_")
        info = infos.get(files.get(name) or "")
        if info and info["thumb"]:
            path = download(info["thumb"], slugify(name))
            if path:
                entry.update(file=path, source="wikimedia", image_page=info["page"],
                             author=info["author"], license=info["license"])
        manifest[name] = entry
    save_manifest(manifest)
    return manifest


async def apply_to_db(manifest):
    sys.path.insert(0, BACKEND)
    from sqlalchemy import update
    from app.db.session import async_session_maker
    from app.models.all_models import Player

    changed = 0
    async with async_session_maker() as session:
        async with session.begin():
            for name, entry in manifest.items():
                # Only players with a photo: never blank out a photo URL set by hand in the admin
                if not entry.get("file"):
                    continue
                result = await session.execute(
                    update(Player).where(Player.name == name).values(image=entry.get("file")))
                changed += result.rowcount or 0
    print(f"Database: photo paths written for {changed} player rows.")


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--refresh", action="store_true", help="look everyone up again")
    parser.add_argument("--apply", action="store_true", help="also update the database")
    parser.add_argument("--apply-only", action="store_true", help="only update the database from the manifest")
    args = parser.parse_args()

    manifest = load_manifest() if args.apply_only else fetch(args.refresh)
    if not args.apply_only:
        names = {p["name"] for p in load_players()}
        with_photo = sorted(n for n in names if (manifest.get(n) or {}).get("file"))
        missing = sorted(names - set(with_photo))
        by_source = {}
        for n in with_photo:
            by_source[manifest[n]["source"]] = by_source.get(manifest[n]["source"], 0) + 1
        print(f"Photos: {len(with_photo)}/{len(names)} "
              + ", ".join(f"{k} {v}" for k, v in sorted(by_source.items())))
        print(f"No photo ({len(missing)}): add one as public/players/manual/<Player Name>.jpg")
    if args.apply or args.apply_only:
        asyncio.run(apply_to_db(manifest))


if __name__ == "__main__":
    from app.core.console import utf8_output

    utf8_output()
    main()
