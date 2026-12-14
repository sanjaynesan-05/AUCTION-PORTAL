# IPL Auction Portal

An IPL auction game with two ways to play:

- **The 12-device network game** (below): friends bid against each other from their phones.
- **The solo simulator:** you against nine computer teams, in the browser (see [Solo simulator](#solo-simulator)).

Both offer two auctions:
- **2027 Mini Auction:** the real retained squads and remaining purses.
- **Mega Auction:** everyone back in the pool, retained stars too; every team gets ₹130 Cr and an empty squad.

The network game runs on one PC, and every device on the same Wi-Fi joins through a browser:

- **Admin (1):** the auctioneer. Puts players up, then sells them or marks them unsold.
- **Presenter (1):** the TV or projector screen. Shows the player, the live bid and the SOLD/UNSOLD banners.
- **Teams (10):** one device per franchise (CSK, MI, RCB, KKR, SRH, DC, PBKS, RR, GT, LSG). A team sees the player under the hammer, its own purse and squad, and one big **BID** button.

The stack:
- **Backend:** FastAPI, async SQLAlchemy and Alembic on Postgres (Neon works), in `backend/`.
- **Frontend:** React 18, Vite, TypeScript, Zustand and Tailwind, in `src/`.
- **Data:** the IPL 2027 auction.
  - The 184 players the franchises retained are already in their squads (`backend/data/ipl_2027_retained.csv`).
  - Each team starts with its real remaining purse (`backend/data/ipl_2027_team_purses.csv`).
  - The 167-player auction pool is in `backend/data/ipl_2027_players.csv`.

## Run a game

```powershell
.\start-local.ps1
```

This starts the backend and frontend in two windows. It prints the address the other devices open, for example `http://192.168.0.105:5173`. Every device must be on the same Wi-Fi as this PC.

| Who       | Login                                  | Lands on     |
|-----------|----------------------------------------|--------------|
| Admin     | `admin` / `admin123`                   | `/admin`     |
| Presenter | `presenter` / `presenter123`           | `/presenter` |
| Team      | team code in lower case + `2027`, e.g. `csk` / `csk2027`, `mi` / `mi2027`, `rcb` / `rcb2027` | `/team` |

The **Quick Access** tab on the login page lets a team tap its name instead of typing the username, but it still needs the password. To change any password, edit `src/data/mockUsers.ts`.

**Other devices can't connect?** Windows Firewall is blocking port 5173. Allow it once from an **Administrator** PowerShell:

```powershell
New-NetFirewallRule -DisplayName "IPL Auction (LAN)" -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow -Profile Private
```

Also make sure Windows calls your Wi-Fi a **Private** network (Settings → Network & internet → Wi-Fi → your network).

Only port 5173 is opened to the network. The frontend forwards `/api` and `/ws` to the backend, which listens only on this PC (port 8000).

Options:
- `.\start-local.ps1 -Migrate` applies database migrations first. Use it after pulling new code.
- `.\start-local.ps1 -Seed` applies migrations, then reloads the retained players, the purses and the auction pool. **This wipes the current auction.**

## First-time setup

1. Install Node 18 or later and Python 3.11 or later.
2. Install the backend packages:
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\pip install -r requirements.txt
   ```
3. Copy `backend/.env.example` to `backend/.env` and set `DATABASE_URL`. A Neon URL with `?sslmode=require` works as is.
4. Run `.\start-local.ps1 -Seed` once to create the tables, the 10 teams and the players.

## How the auction works

1. **Admin → Bidding tab:** click a player to put them up. Every screen switches to that player.
2. **Teams bid from their own devices.** The BID button always offers the next valid amount: the base price to open, then IPL increments (+5L up to ₹1 Cr, +10L up to ₹2 Cr, +20L up to ₹5 Cr, then +25L).
   - The backend locks the auction while it takes a bid, so if two teams tap the same amount together, only the first counts. The other team sees the new price.
   - A team can't outbid itself, overspend its purse, go past 25 players or sign more than 8 overseas players.
   - The admin can also set the price by hand (quick bids or + / −), for example to call an opening price.
3. **Mark as SOLD:** the dialog preselects the team holding the highest bid, at the live price. Confirm, and the purse and squad update on every screen, along with a SOLD banner.
4. **Mark as Unsold:** the player is set aside. Unsold players stay at the bottom of the admin's list and can be brought back.
5. **Settings tab → New auction** starts again, in the mode you pick. Sales and bids are cleared either way.
   - **New 2027 Mini Auction:** teams get their retained squads and post-retention purses back, and the 167 shortlisted players go under the hammer.
   - **New Mega Auction:** all 351 players go into the pool, and every team gets ₹130 Cr and an empty squad.
     - It opens with two marquee sets (the 20 highest-rated players), then rounds of batters, all-rounders, keepers and bowlers, best first.
     - Retained players have no official base price, so in Mega mode they get one from their rating (₹30L to ₹2 Cr).
   - **Restart current auction** keeps the mode you're in.

Players can be added, edited or deleted in the **Players** tab. Sold and retained players can't be deleted.

## Solo simulator

Open **Play solo vs computer** on the login page (or go to `/simulator`). No login is needed. It runs entirely in the browser and never touches the auction database, so it works even while a network game is on.

1. Choose **2027 Mini** or **Mega**, pick your team, and pick a difficulty:
   - **Easy:** rivals misjudge players, under-rate stars and are slow to bid.
   - **Medium:** fair prices and balanced squads.
   - **Hard:** sharp valuations and whole-squad planning; they make you pay more for players you chase and bid in the last seconds.
2. Choose a length:
   - **Quick:** the top 60 players in Mini; the top 150 in Mega, with squads of 12+.
   - **Full:** every player.
3. The auctioneer runs the clock. Each bid restarts it.
   - Bid with the **BID** button or Space. **Pass** (P) skips a player you don't want.
   - **1x/3x** speeds the clock up; Esc pauses.
   - Unsold players come back once at the end.
4. The same rules apply as in the network game: 18–25 players and at most 8 overseas. You can't spend the money you need to fill your minimum squad.
5. **Results:** every squad is scored and ranked.
   - Score = the best XI (1+ keeper, at most 4 overseas, 5+ bowling and batting options; stars count extra) + bench depth + value for money − penalties.
   - Your best score for each mode, length, team and difficulty is kept in the browser.

The simulator code is in `src/sim/`; the screens are in `src/components/sim/`. Its player list, `src/sim/players2027.json`, is generated from the same CSVs: run `python export_sim_data.py` in `backend/` after changing them. The difficulty levels were tuned with automatic test games.

## Money and data notes

- The backend stores money in **rupees**; the UI shows **lakhs** (100L = ₹1 Cr). The conversions are in `src/utils/api.ts`.
- `points` (the player "rating") is an **estimate**, based on capped status, base-price tier and IPL track record. It is not an official number.
- **Retentions** come from the IPL 2027 retention lists published in November 2026 (Sunday Guardian, cross-checked with Yahoo Sports).
  - Those lists give names only. Roles, nationalities and ratings for retained players were filled in by hand.
  - There are no per-player retention prices, so retained players show as "Retained" with no price. Each team's purse is its reported remaining purse.
- The player pool keeps every capped player on the shortlist (except four aged 39+), the top uncapped tiers (sets 6–17), and a few proven IPL names from later sets. Set codes, base prices and ages follow the official list. Sources: Wisden, CricTracker, Khelnow.

## Useful commands

```powershell
npm run typecheck                                   # TypeScript check
npm run lint                                        # ESLint
npm run build                                       # production build
cd backend; .\.venv\Scripts\python -m alembic upgrade head   # migrations only
cd backend; .\.venv\Scripts\python seed_players.py           # reload players (wipes auction)
cd backend; .\.venv\Scripts\python export_sim_data.py         # rebuild the simulator's player list
```

The backend tests in `backend/tests` **delete all data** in the database they run against. They are skipped unless `ALLOW_DESTRUCTIVE_DB_TESTS=1` is set; point `DATABASE_URL` at a throwaway database first.

API docs: http://localhost:8000/docs (while the backend is running).
