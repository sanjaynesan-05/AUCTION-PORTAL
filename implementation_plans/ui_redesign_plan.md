# UI Redesign Plan — "Floodlit": modern sports broadcast × restrained glass

## 1. Where we are today

| Screen | File | Problem |
|---|---|---|
| Login | `src/pages/Login.tsx` | Generic centered card, gradient trophy icon, yellow→orange→red gradient button, "Sparkles". It looks like a template. |
| Admin | `src/pages/AdminPanel.tsx` (1,348 lines) | Every tab in one file. Slate/purple gradient, the same `bg-white/10` card everywhere. |
| Team device | `src/pages/TeamPanel.tsx` | Used on 10 phones/laptops to bid. Needs a phone-first layout with one big bid button. |
| Simulator | `src/pages/Simulator.tsx` + `components/sim/*` | Its own look (fireworks, rounded-3xl cards). |
| Presenter (TV) | `src/pages/PresenterPanel.tsx` + `TVBroadcastPlayer.tsx` | Indigo/purple glow frame, small text stack, the bid is just a number. No broadcast "moment". |
| Sold/Unsold | `SoldUnsoldModal.tsx` | 320px modal with a rotated stamp. Undersized for the most important moment of the night. |
| Players | `src/pages/PlayersPage.tsx` | Inline `style={}` objects, separate visual language. |
| Shared | `index.css` | Leftover confetti, stamp, neon and diagonal-line CSS; three competing visual themes. |

(The old `Enhanced*`, `Old*` and `ViewerScreen` pages are already deleted in the main checkout.)

## 2. Design direction

**Idea:** a night match under floodlights. The page is dark like a stadium at night, light falls from above, and the **leading bidder's team colour floods the stage**. Glass is used only where something sits *on top of* the stage (the header, the bid panel, overlays), the way broadcast graphics sit over the camera feed.

"Class" comes from restraint: one typeface family, one accent, hairline borders, tabular numbers.
"Mass" comes from scale and the moment: huge condensed numerals, a full-bleed SOLD sequence, and the team-colour takeover.

### What we will not do (the "AI slop" list)
- No purple/indigo/pink gradients and no gradient text.
- No glow on every element. Glow appears only on LIVE and on the active bidder.
- No glass on every card. At most 3 glass layers on screen at once; everything else is solid surface.
- No Sparkles/Crown/Trophy icons as decoration. Icons only where they carry meaning.
- No rounded-3xl blobs. Radii stay tight (6–14px). Broadcast graphics use sharp, skewed edges.
- No emoji, no "Welcome back 👋" copy, no centered hero on the working screens.
- Inter is not used. (It is the default of every generated UI.)

## 3. Design tokens (Tailwind `theme.extend` + CSS variables)

**Colour**
| Token | Value | Use |
|---|---|---|
| `ink-950` | `#07080B` | page background |
| `ink-900` | `#0D0F14` | solid surfaces |
| `ink-800` | `#151821` | raised surfaces, inputs |
| `line` | `rgba(255,255,255,0.08)` | hairline borders |
| `text-hi / mid / lo` | `#F4F5F7` / `#A3A8B4` / `#6B7180` | three text levels only |
| `gold` | `#E8B341` | the single accent: money, primary actions, SOLD |
| `live` | `#FF3B30` | LIVE indicator only |
| `unsold` | `#8A8F9C` | UNSOLD (neutral, not alarm red) |
| `--team` | runtime | set from the current bidder's `primaryColor`; drives the stage wash, bid panel edge and SOLD band |

**Type:** one variable family, **Archivo** (width axis 62–125), self-hosted via `@fontsource-variable/archivo`.
- Display: Archivo, width 62 (condensed), weight 800, uppercase, tight tracking. Used for player names, the bid figure and section titles.
- UI/body: Archivo, width 100, weight 400–600.
- All numbers use `tabular-nums` so the bid and purse figures do not jitter.
- Scale: 12 / 14 / 16 / 20 / 28 / 40 / 64 / 96 / 160px (the last for the TV bid figure).

**Glass recipe** (one `.glass` utility in `@layer components`, used sparingly):
- `background: rgba(16,18,24,0.55)`, `backdrop-filter: blur(20px) saturate(140%)`
- 1px border at the top edge `rgba(255,255,255,0.14)`, fading to `0.04` at the bottom (light from above)
- `box-shadow: inset 0 1px 0 rgba(255,255,255,0.06), 0 24px 48px -24px rgba(0,0,0,0.6)`
- 2–3% grain overlay (SVG noise) to stop banding
- `@supports not (backdrop-filter)` fallback to a solid `ink-900`

**Background ("floodlights"):** two large soft radial lights from the top corners, a faint mowed-pitch stripe (repeating linear gradient at 2% opacity), and a `--team` bloom at the bottom that cross-fades when the bidder changes. Pure CSS, no images.

**Motion** (framer-motion is already installed): three tokens only. `snap` 180ms for UI, `swing` 420ms for panels, `slam` a spring for SOLD. Bid change uses a digit roll. Everything respects `prefers-reduced-motion`.

**Money:** one `formatMoney()` helper: `≥ 100 L → ₹12.50 Cr`, otherwise `₹75 L`. Used everywhere, replacing the scattered `₹{x}L` strings.

## 4. Shared components (`src/components/ui/`)

`GlassPanel`, `Surface`, `Button` (primary gold / ghost / danger), `IconButton`, `Input`, `Select`, `Tabs`, `Modal`, `StatTile`, `Pill` (role/status), `LiveDot`, `TeamCrest` (logo with initials fallback in team colour), `PlayerPortrait` (photo with initials fallback), `Money`, `BidTicker` (digit roll), `EmptyState`.

Pages are then built only from these, so the look cannot drift again.

## 5. Screen by screen

### 5.1 Presenter / TV stage (highest priority; this is what the room sees)
Designed for 1920×1080 on a projector, readable from the back of the hall.
- **Top bar (glass):** event mark at left, current set name, a LIVE pill, and the clock.
- **Stage:** portrait on the left, cut on a slight skew with a `--team` edge light. On the right, a broadcast-style **lower-third name strip** (skewed band with the condensed name), then a 3-column spec row: Role · Nation · Age.
- **Bid block (glass, the hero):** "CURRENT BID" label, the figure at 160px condensed in gold with a digit roll, and below it the leading team's crest plus short name on a `--team` band. When the bidder changes, the whole stage wash cross-fades to the new team's colour.
- **Base price** becomes a small, quiet figure. It is reference, not the story.
- **Paused:** dims the stage and shows a centred "AUCTION PAUSED" bar, instead of a pulsing pill.
- **Idle ("Auction room ready"):** large condensed title, set list or upcoming player count, slow floodlight drift.
- **SOLD sequence** (replaces `SoldUnsoldModal`): a full-width diagonal band in the team's colour slams in, with "SOLD" and the price in gold, the team crest and the player name. It holds for 5 seconds, then clears. **UNSOLD:** the same band in neutral grey with no celebration. The confetti CSS is removed.

### 5.2 Admin
Split `AdminPanel.tsx` into one file per tab under `pages/admin/` (shell, Overview, Auction Desk, Players, Teams, Analytics, Settings). There are no logic changes; the existing `useAuctionSync` calls move as they are.
- **Shell:** a slim left rail (icons plus labels, collapsing to icons at < 1280px) instead of top tabs. The top bar shows auction status, the current player and LIVE state, so they are visible from every tab.
- **Auction Desk** (was "Bidding"), the operator's cockpit:
  - Left: player queue with search, grouped by set.
  - Centre: current player card, big bid figure, one large "+ next increment" button driven by the existing `getNextBidIncrement` (+5 L to ₹1 Cr, +10 L to ₹2 Cr, +20 L to ₹5 Cr, then +25 L), plus ×2 and ×5 jumps and a manual input.
  - Right: a 10-team grid. Each tile shows crest, purse left and squad count, has a purse bar, and is disabled when the team cannot afford the bid.
  - **SOLD** (gold) and **UNSOLD** (ghost) are large, separated from the increments, with a confirm step. Keyboard shortcuts: `1–0` pick a team, `+` increments, `S` sold, `U` unsold.
- **Overview:** 4 stat tiles (sold, unsold, remaining, total spent), a "Now on stage" card, a recent sales list, and team spend as horizontal bars.
- **Players CMS:** a dense table with sticky header, role and status pills, and a side drawer for add/edit instead of a centred modal.
- **Teams:** cards with crest, purse bar, and squad grouped by role.
- **Analytics:** top buys, spend by team, role split. Simple bars in the team colours; no chart library is needed.
- **Settings:** reset auction moved into a "danger zone" with a typed confirmation.

### 5.3 Login
Split screen. Left 60%: a floodlit stage with the 10 team crests in a slow marquee and a large condensed event title. Right 40%: a solid (not glass) form with username, password and a gold "Enter auction room" button. Keep the existing role routing. The two-tab login/demo switch becomes small "Sign in as admin / presenter" quick-fill links for local use.

### 5.4 Players page (public list)
Rebuild on the shared components and remove the inline styles. Sticky set tabs, a card grid with portrait, name, role pill and base price; sold players show the team crest and price.

### 5.5 Team device (`/team`)
Phone first, because it runs on 10 handsets. At the top: team crest, purse left and squad count on a `--team` band. In the middle: the current player portrait, name and current bid. At the bottom: one thumb-sized "BID ₹x" button in gold that disables, with the reason shown, when the team leads, cannot afford the bid or is paused. Below that, a collapsible squad list. A haptic `navigator.vibrate` fires when the team is outbid.

### 5.6 Simulator
Reuse the stage, bid block and SOLD sequence from the presenter, so the simulator is a rehearsal of the real show. Remove the separate fireworks style.

### 5.7 System screens
`Loading` becomes a thin gold progress line plus the event mark. `ErrorBoundary` and `Unauthorized` use the same `EmptyState` layout.

## 6. Delivery phases

| Phase | Scope | Done when |
|---|---|---|
| **P0 Foundation** ✅ | Tokens in `tailwind.config.js`, font, `index.css` rewrite (remove legacy CSS), `formatMoney`, `ui/` primitives | Primitives render on a temporary `/styleguide` route (removed at the end) |
| **P1 Presenter** ✅ | Stage, bid block, team-colour takeover, SOLD/UNSOLD sequence, idle and paused states, ticking clock | 1920×1080 screenshot reads cleanly; SOLD sequence triggered from admin works |
| **P2 Admin** ✅ | Split file, shell, Auction Desk, Overview, Players CMS, Teams, Analytics, Settings | Full auction flow (select, bid, sold/unsold, reset) works exactly as before |
| **P3 Team device, Login, Players, Simulator, system screens** ✅ | §5.3–5.7 | All routes on the new system |
| **P4 Cleanup and QA** ✅ | Remove legacy CSS and `/styleguide`; `typecheck`, `lint`, `build`; check at 1920, 1440, 1024 and 375 widths; check reduced motion and keyboard focus | Clean build, no unused files |

## 7. Risks and guardrails
- **`backdrop-filter` cost on the projector machine:** cap glass layers, and never animate blurred elements (animate opacity/transform on children instead).
- **Team colours with low contrast** (e.g. GT `#1B2631`, KKR `#3A225D` on ink): compute luminance and lift dark team colours for washes and edges. Text on team bands switches between dark and light automatically.
- **Missing photos:** `TeamCrest` and `PlayerPortrait` always have a styled fallback, with no ui-avatars dependency. Player photos are cached locally first (see `player_photos_plan.md`).
- **Behaviour regressions in the admin split:** a pure move of JSX and handlers, with no store or API changes in this work.
- **New dependency:** only `@fontsource-variable/archivo`. Nothing else.
