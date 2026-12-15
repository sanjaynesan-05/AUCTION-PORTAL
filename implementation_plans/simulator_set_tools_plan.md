# Simulator: see the set, skip the set, instant pass

Three small changes to `/simulator`, all inside the existing engine/screen pair.

1. **See the set** – a list of the players on the block's set, with what each one went for.
2. **Skip set** – one click finishes the rest of the current set without you and shows a summary.
3. **Pass = instant** – passing on a player no longer plays out the computer bidding; only the final result (SOLD / UNSOLD) is shown.

---

## 1. Engine — `src/sim/engine.ts`

### 1.1 Remember every result

- `private resultByLot = new Map<Lot, LotResult>()`, filled in `closeLot()` (the same lot object is in `this.lots`, including the round-2 copies, so identity works).
- `resultFor(lot: Lot): LotResult | null` for the screens.

### 1.2 The set on the block

- `setNumberOf(lot)` → `lot.player.mini.set` / `.mega.set` by mode (the expression `openNextLot` already uses).
- `currentSet(): SetInfo | null` — the lot on the block (also valid during `BREAK`, when the closed lot is still `current`):

```ts
export interface SetInfo {
  number: number;
  name: string;
  round: 1 | 2;
  lots: Lot[];   // auction order: same setName + same round
  done: number;  // lots that already have a result
}
```

Filtering by `setName` **and** `round` keeps the round-2 repeat lots (appended at the end of `lots`) out of the round-1 list.

### 1.3 Silent bids

- `private silent = false`.
- `pushEvent` drops `BID` events while silent and does **not** bump `eventCount` either — SimRoom diffs `eventCount` against `events.slice(-n)`, so the counts must stay exact.
- `SOLD` / `UNSOLD` are still pushed, so the feed and the "latest" column show outcomes only.

### 1.4 Resolve a lot at once

```ts
private settleNow() {
  const lot = this.current;
  let guard = 0;
  while (this.current === lot && this.phase === 'LOT' && guard++ < 4000) this.tick(250);
}
```

Same code path as live play (`runComputerTeams` → `closeLot`), only with 250 ms steps, so purses, squads, unsold round and valuations stay identical to a normally played lot.

### 1.5 Pass

`userPass()` keeps its guards (LOT phase, user not leading) and becomes:

- `current.userPassed = true`
- `silent = true`, `settleNow()`, `silent = false`
- `version++`

The lot closes → phase `BREAK` with `lastResult` set, so the existing `HammerMoment` shows *SOLD — team, price* (or *UNSOLD*), and the stage already shows the final price and winning team. No bid events, no bid sounds, no "outbid" toasts.

### 1.6 Skip set

```ts
export interface SetSummary {
  number: number;
  name: string;
  round: 1 | 2;
  sold: LotResult[];
  unsold: Lot[];
  total: number;
}

skipSet(): SetSummary | null; // only while phase === 'LOT', null otherwise
```

- take the on-block lot's set, then loop while the next lot is still in it:
  - `current.userPassed = true` (your team sits out the whole set),
  - `settleNow()`, collect the result into `sold` / `unsold`,
  - open the next lot immediately: `breakUntil = now; tick(0)`,
- stop on a different set/round or `DONE` (guard counter for safety),
- `silent` restored in `finally`, one `version++` at the end.

Edge cases:
- last lot of the set → a one-lot summary;
- last set of the auction → phase `DONE`, results screen takes over (no summary modal flashes);
- squads at 25 / purse reserved for the minimum squad → the same `bidBlocker` / `maxPriceFor` rules decide who buys, nothing special.

---

## 2. Screen — `src/components/sim/SimRoom.tsx`

### 2.1 Set chip in the top bar

Next to `Lot x / y`: a compact button `Set 4 · Capped All-rounders` (Layers icon) that opens the new **Set** drawer. On phones the set name truncates.

### 2.2 New drawer tab "Set"

`Drawer = 'squad' | 'teams' | 'feed' | 'set'`; the Segmented in the drawer header gets a fourth option (count = players left).

`SetPanel` (new, next to `SquadPanel` / `TeamsPanel`):
- header: `Set 4 · Capped All-rounders`, `Pill "Unsold round"` for round 2, progress `3 of 8 auctioned`;
- rows in auction order: role tag, name, OS marker, rating, base — right side:
  - on the block → gold `On the block` + ring,
  - sold → crest + gold price (`MI ₹8.5 Cr`),
  - unsold → muted `Unsold`,
  - upcoming → `—`;
- footer button `Skip the rest of this set` (opens the same confirmation as the dock button).

### 2.3 Dock: Pass and Skip set

- **Pass** stays in place. Tooltip: "Not interested: the result appears at once". Disabled when not `LOT`, paused, or you hold the bid.
- **Skip set** — new ghost button (`ChevronsRight`, `h-16`, `Skip set` / `Set` on phones) beside Pass → confirmation `Modal`:
  > Skip the rest of Set 4? 5 of 8 players left. Your team will not bid in this set.
  >
  > Keep playing · Skip set
- Keyboard: `Shift+S` skips the set; `S`/`P` still pass, `Esc` unchanged. The hint line under the bid button is updated.

### 2.4 Wiring

- `pass()` → `game.userPass()` only. The SOLD/UNSOLD hammer card is the feedback, so no toast.
- `skip()`:
  - `const before = game.eventCount; const summary = game.skipSet();`
  - remember `game.eventCount - before` in a ref and mute the sounds of exactly those events (no burst of 8 hammer sounds), then
  - `setSetSummary(summary)`.
- **Set summary modal** (center, `max-w-lg`, auto-opens after a skip): `Set 4 · Capped All-rounders`, `3 sold · 2 unsold`, a row per player with team crest + price or `Unsold`, footer `Carry on`.
- The game clock pauses while the skip confirmation or the summary is open (same ref guard as `paused`, so nothing moves behind the modal).
- Visuals elsewhere (stage, hammer, results screen, 3x turbo) are untouched.

---

## 3. Types — `src/sim/types.ts`

Add `SetInfo` and `SetSummary` (used by the engine and the screen).

## 4. Files touched

| File | Change |
| --- | --- |
| `src/sim/types.ts` | `SetInfo`, `SetSummary` |
| `src/sim/engine.ts` | result map, silent events, `settleNow`, `userPass`, `skipSet`, `currentSet`, `resultFor` |
| `src/components/sim/SimRoom.tsx` | set chip, `SetPanel` + drawer tab, Skip set button, confirm + summary modals, tick guard, key hints |

No changes to `SimResults`, `SimSetup`, `data.ts`, `ai.ts`, `rules.ts` or the live auction.

## 5. Verification

- `npm run typecheck`, `npm run lint`, `npm run build`.
- Manual, Mini FULL and Mega QUICK:
  - pass on a lot → SOLD/UNSOLD card at once, feed has no bids for that lot, no bid sounds;
  - skip a set → summary matches the feed, next player is from the next set, purses/squads consistent with the summary;
  - skip the last lot of the set / last set of the auction;
  - a team at 25 players or with a reserved purse still cannot buy;
  - Set drawer shows live status and updates as lots close;
  - 3x turbo, pause, and the keyboard shortcuts still behave.
