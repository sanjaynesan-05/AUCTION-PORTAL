# Player photos: can we fetch them by name?

## Findings (checked 14 Dec 2026 against all 351 names: 167 in the auction pool + 184 retained)

| Source | Works by name? | Allowed? | Verdict |
|---|---|---|---|
| **Wikipedia / Wikimedia Commons** (MediaWiki API) | Yes. 326 of 351 names have a cricketer article, but only **~126 have a freely licensed photo**. Internationals are covered well; uncapped domestic players mostly are not. | Yes. Public API, CC-BY / CC-BY-SA / public-domain images. Attribution must be kept. | **Use: automatic source** |
| Wikidata `P18` (image property) | Same Commons pool. Adds a few when the article has no lead image. | Yes | Use as a second try |
| Official IPL site (iplt20.com) | Has studio headshots of every squad player, but the squad page loads them in the browser from `/api/`, which robots.txt disallows. Photos are © BCCI. | No | Not used |
| ESPNcricinfo / Cricbuzz | Good coverage, but needs scraping. | Their terms forbid it. | Not used |
| Manual drop-in | Any photo you have rights to | Yes | **Use: fills the gaps** |

**Matching must be strict.** A plain search for "<name> cricketer" returned wrong people in the probe: "Badal Rawat" matched Virat Kohli, "Money Grewal" matched Jack Hobbs, and "Ravi Singh" matched a Dutch cricketer. A match is accepted only if all of these hold:
1. The article's short description says *cricketer*.
2. The title, without its "(cricketer)" suffix, matches the player's name. Word order, initials and middle names are allowed to differ.
3. The nationality in the description agrees with the player's nationality.
4. If we know the player's age, the "born YYYY" in the description agrees within ±1 year.

Expected result: roughly 110–125 photos (about a third). The rest keep the styled initials, or you drop a photo in manually.

## Design

- **Script:** `backend/fetch_player_images.py` (run from `backend/` with the venv python).
- **Storage:** photos are downloaded once into `public/players/<slug>.<ext>` at 640px wide. The app then works with no internet on the local Wi-Fi, and Vite serves them at `/players/...`.
- **Manifest:** `backend/data/player_images.json` maps name → file, the Wikipedia article, the Commons file page, the author and the licence. That gives attribution and makes reruns incremental.
- **Manual photos:** put `public/players/manual/<Player Name>.jpg` (also `.png`, `.webp`) in the folder. Manual photos always win over Wikipedia.
- **Wrong match:** set `"locked": true, "file": null` on that player in the manifest, and the script will leave them alone.
- **Database:** `seed_players.py` reads the manifest, so a reseed keeps photos. `fetch_player_images.py --apply` writes the paths into the running database without wiping the auction.
- **Politeness:** batched API calls (50 titles per request), about 1 request per second, `Retry-After` honoured on HTTP 429, and a descriptive User-Agent.

## Commands
```
cd backend
.\.venv\Scripts\python fetch_player_images.py           # find + download missing photos
.\.venv\Scripts\python fetch_player_images.py --apply   # ...and update the database now
.\.venv\Scripts\python fetch_player_images.py --refresh # look everyone up again (locked/manual kept)
```
