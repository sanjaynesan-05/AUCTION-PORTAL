import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronsRight, Gavel, Layers, ListOrdered, Pause, Play, SkipForward, Users, Volume2, VolumeX, X, Zap } from 'lucide-react';
import type { AuctionGame } from '../../sim/engine';
import type { GameEvent, Lot, Role, SetSummary, TeamState } from '../../sim/types';
import { formatLakhs, MAX_OVERSEAS, MAX_SQUAD, overseasCount, ROLES } from '../../sim/rules';
import { DIFFICULTY_INFO, MODE_INFO } from '../../sim/data';
import { sfx } from '../../sim/sound';
import type { Player, Team } from '../../store/useAuctionStore';
import { Stage } from '../broadcast/Stage';
import { HammerMoment } from '../broadcast/HammerMoment';
import { Button, IconButton, Meter, Modal, Money, Pill, Segmented, TeamCrest } from '../ui';
import { teamStyle } from '../../lib/teamColor';

interface Props {
  game: AuctionGame;
  onFinish: () => void;
  onQuit: () => void;
}

type Drawer = 'squad' | 'teams' | 'set' | 'feed';

const ROLE_SHORT: Record<Role, string> = { Batter: 'BAT', 'All-rounder': 'AR', Wicketkeeper: 'WK', Bowler: 'BOWL' };

// The simulator's own objects, shaped like the live auction's so the broadcast stage can show them
function stagePlayer(lot: Lot, game: AuctionGame): Player {
  const p = lot.player;
  return {
    id: p.id,
    name: p.name,
    role: p.role,
    nationality: p.nationality,
    age: p.age,
    image: p.image ?? '',
    sold: false,
    unsold: false,
    retained: false,
    realRetention: Boolean(p.retainedBy),
    setNumber: game.config.mode === 'MEGA' ? p.mega.set : p.mini.set,
    setName: lot.setName,
    basePrice: lot.base,
    points: p.rating,
  };
}

function stageTeam(t: TeamState): Team {
  return {
    id: t.info.code,
    name: t.info.name,
    shortName: t.info.code,
    purse: t.purse,
    startingPurse: t.startingPurse,
    logo: t.info.logo,
    players: [],
    color: t.info.color,
    primaryColor: t.info.color,
    secondaryColor: '#ffffff',
  };
}

function Crest({ team, className = 'h-6 w-6' }: { team: TeamState; className?: string }) {
  return <TeamCrest logo={team.info.logo} shortName={team.info.code} color={team.info.color} className={className} />;
}

export default function SimRoom({ game, onFinish, onQuit }: Props) {
  const [, setVersion] = useState(0);
  const [paused, setPaused] = useState(false);
  const [turbo, setTurbo] = useState(false);
  const [muted, setMuted] = useState(sfx.muted);
  const [drawer, setDrawer] = useState<Drawer | null>(null);
  const [toast, setToast] = useState<{ text: string; tone: 'bad' | 'info'; id: number } | null>(null);
  const [confirmQuit, setConfirmQuit] = useState(false);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [setSummary, setSetSummary] = useState<SetSummary | null>(null);
  /** The player the user passed on, so the result is shown even at 3x speed */
  const [passedLotId, setPassedLotId] = useState<string | null>(null);
  const confirmRef = useRef(confirmQuit);
  confirmRef.current = confirmQuit;
  const pausedRef = useRef(paused);
  const turboRef = useRef(turbo);
  const drawerRef = useRef(drawer);
  pausedRef.current = paused;
  turboRef.current = turbo;
  drawerRef.current = drawer;
  // The clock stands still behind a question or a set summary
  const confirmSkipRef = useRef(confirmSkip);
  confirmSkipRef.current = confirmSkip;
  const summaryRef = useRef(setSummary);
  summaryRef.current = setSummary;
  /** Events from a skipped set that should arrive without a burst of sounds */
  const quietRef = useRef(0);

  const showToast = useCallback((text: string, tone: 'bad' | 'info' = 'info') => {
    const id = Date.now();
    setToast({ text, tone, id });
    window.setTimeout(() => setToast(t => (t?.id === id ? null : t)), 1800);
  }, []);

  // Sounds for whatever just happened in the room
  const react = useCallback((e: GameEvent, prevLeader: string | null) => {
    const me = game.config.userTeam;
    if (e.kind === 'BID') {
      if (e.team === me) sfx.myBid();
      else if (prevLeader === me) {
        sfx.outbid();
        showToast(`Outbid by ${e.team}`, 'bad');
      } else sfx.rivalBid();
    } else if (e.kind === 'SOLD') {
      if (e.team === me) sfx.win();
      else sfx.hammer();
    } else if (e.kind === 'UNSOLD') {
      sfx.unsold();
    }
  }, [game, showToast]);

  // Game clock: the engine only moves when we tick it (20 times a second is plenty for an auction)
  useEffect(() => {
    let last = performance.now();
    let seen = -1;
    let seenEvents = game.eventCount;
    let leader = game.current?.leader ?? null;
    let lot = game.lotIndex;
    let callout = game.callout;
    let second = Infinity;
    const timer = window.setInterval(() => {
      const t = performance.now();
      const dt = Math.min(250, t - last); // a throttled background tab doesn't fast-forward the auction
      last = t;
      const idle = pausedRef.current || confirmSkipRef.current || summaryRef.current !== null;
      if (!idle) game.tick(dt * (turboRef.current ? 3 : 1));

      if (game.eventCount !== seenEvents) {
        const fresh = game.events.slice(-Math.min(game.eventCount - seenEvents, game.events.length));
        seenEvents = game.eventCount;
        for (const e of fresh) {
          // A skipped set arrives all at once: no burst of hammer sounds
          if (quietRef.current > 0) quietRef.current--;
          else react(e, leader);
          if (e.kind === 'BID') leader = e.team;
        }
      }
      if (game.lotIndex !== lot && game.phase === 'LOT') {
        lot = game.lotIndex;
        leader = null;
        second = Infinity;
        sfx.nextLot();
      }
      const c = game.current;
      if (game.phase === 'LOT' && c?.leader) {
        const s = Math.ceil(c.clock / 1000);
        if (s <= 3 && s < second) sfx.tick(s <= 1);
        second = s;
      } else second = Infinity;
      if (game.callout !== callout) {
        callout = game.callout;
        if (callout) sfx.going();
      }

      if (game.version !== seen) {
        seen = game.version;
        setVersion(seen);
      }
      if (game.phase === 'DONE') {
        window.clearInterval(timer);
        onFinish();
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [game, onFinish, react]);

  const bid = useCallback(() => {
    sfx.unlock();
    if (pausedRef.current || confirmSkipRef.current || summaryRef.current !== null) return;
    const err = game.userBid();
    if (err) showToast(err, 'bad');
  }, [game, showToast]);

  const pass = useCallback(() => {
    if (pausedRef.current || confirmSkipRef.current || summaryRef.current !== null) return;
    setPassedLotId(game.current?.lot.player.id ?? null);
    game.userPass();
  }, [game]);

  /** Sit out the rest of the set: every lot in it finishes at once, then a summary */
  const skipSet = useCallback(() => {
    setConfirmSkip(false);
    const before = game.eventCount;
    const summary = game.skipSet();
    if (!summary) return;
    quietRef.current = Math.max(0, game.eventCount - before);
    if (game.phase !== 'DONE') setSetSummary(summary);
  }, [game]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || confirmRef.current) return;
      // A question or a set summary is in front: it handles its own keys
      if (confirmSkipRef.current || summaryRef.current !== null) return;
      const key = e.key.toLowerCase();
      if (key === 's' && e.shiftKey) {
        e.preventDefault();
        setConfirmSkip(true);
      } else if (e.key === ' ' || key === 'b') {
        e.preventDefault();
        bid();
      } else if (key === 'p' || key === 's') {
        pass();
      } else if (e.key === 'Escape') {
        if (drawerRef.current) setDrawer(null);
        else setPaused(p => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bid, pass]);

  const { config, current, phase, lastResult } = game;
  const user = game.user;
  const player = current?.lot.player;
  const leaderState = current?.leader ? game.team(current.leader) : null;
  const userLeads = current?.leader === config.userTeam;
  const blocker = game.userBlocker;
  const lotNo = Math.min(game.lotIndex + 1, game.lots.length);
  const clockPct = Math.round(game.clockFraction * 100);
  const secondsLeft = current ? Math.max(0, Math.ceil(current.clock / 1000)) : 0;
  const feed = game.events.slice(-40).reverse();
  const userWon = phase === 'BREAK' && lastResult?.team === config.userTeam;
  const resultTeam = lastResult?.team ? game.team(lastResult.team) : null;
  const setInfo = game.currentSet();
  const setLeft = setInfo ? setInfo.lots.length - setInfo.done : 0;

  return (
    <div className="stage grain flex min-h-screen flex-col" style={teamStyle(leaderState?.info.color)}>
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-ink-950/70 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-2.5">
          <Button variant="ghost" size="sm" icon={<X className="h-3.5 w-3.5" />} onClick={() => { setPaused(true); setConfirmQuit(true); }}>
            Quit
          </Button>
          <span className="display text-xl text-hi">{MODE_INFO[config.mode].short}</span>
          <Pill tone="gold">{DIFFICULTY_INFO[config.difficulty].title}</Pill>
          <span className="num hidden text-xs text-lo sm:inline">
            Lot <span className="text-mid">{lotNo}</span> / {game.lots.length}
          </span>
          {current?.lot.round === 2 && <Pill tone="unsold">Unsold round</Pill>}
          {setInfo && (
            <button
              onClick={() => setDrawer('set')}
              title="Players in this set"
              className="flex min-w-0 items-center gap-1.5 rounded-ctl border border-line bg-white/[0.04] px-2.5 py-1 text-xs text-lo transition-colors hover:bg-white/[0.08] hover:text-hi"
            >
              <Layers className="h-3.5 w-3.5 shrink-0 text-gold" />
              <span className="num shrink-0 font-semibold text-hi">Set {setInfo.number}</span>
              <span className="hidden max-w-[13rem] truncate sm:inline">{setInfo.name}</span>
              <span className="num shrink-0 text-lo">{setInfo.done}/{setInfo.lots.length}</span>
            </button>
          )}

          <div className="ml-auto flex flex-wrap items-center justify-end gap-1.5">
            <button
              onClick={() => setDrawer('squad')}
              style={teamStyle(user.info.color)}
              className="flex items-center gap-2 rounded-ctl border border-line bg-white/[0.04] py-1 pl-1 pr-3 transition-colors hover:bg-white/[0.08]"
              title="My squad"
            >
              <Crest team={user} className="h-7 w-7" />
              <span className="text-left leading-tight">
                <Money lakhs={user.purse} className="block text-sm font-bold text-gold" />
                <span className="num block text-2xs text-lo">
                  {user.squad.length}/{MAX_SQUAD} · {overseasCount(user)}/{MAX_OVERSEAS} OS
                </span>
              </span>
            </button>
            <IconButton label="All teams" onClick={() => setDrawer('teams')}>
              <Users className="h-4 w-4" />
            </IconButton>
            <IconButton label="Auction feed" onClick={() => setDrawer('feed')} className="xl:hidden">
              <ListOrdered className="h-4 w-4" />
            </IconButton>
            <IconButton
              label={muted ? 'Sound off' : 'Sound on'}
              onClick={() => {
                sfx.setMuted(!muted);
                setMuted(!muted);
                sfx.unlock();
              }}
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </IconButton>
            <Button
              variant={turbo ? 'primary' : 'ghost'}
              size="sm"
              icon={<Zap className="h-3.5 w-3.5" />}
              onClick={() => setTurbo(t => !t)}
              title="Run the clock 3x faster"
            >
              {turbo ? '3x' : '1x'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              icon={paused ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />}
              onClick={() => setPaused(p => !p)}
            >
              {paused ? 'Resume' : 'Pause'}
            </Button>
          </div>
        </div>
      </header>

      {/* The stage */}
      <main className="relative z-10 flex flex-1 items-center px-4 py-6 sm:px-8">
        {player && current ? (
          <div className="w-full">
            {config.mode === 'MEGA' && player.retainedBy && (
              <p className="mx-auto mb-3 max-w-6xl text-sm text-gold/80">Retained by {player.retainedBy} for 2027, back in the pool</p>
            )}
            <Stage
              key={player.id}
              compact
              player={stagePlayer(current.lot, game)}
              bid={leaderState ? current.bid : 0}
              leader={leaderState ? stageTeam(leaderState) : undefined}
              paused={paused}
            />
          </div>
        ) : (
          <p className="display w-full py-32 text-center text-4xl text-lo">The auctioneer is getting ready</p>
        )}

        <AnimatePresence>
          {toast && (
            <motion.div
              key={toast.id}
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className={`absolute left-1/2 top-4 z-20 -translate-x-1/2 rounded-full border px-4 py-2 text-sm font-bold shadow-lift ${
                toast.tone === 'bad' ? 'border-live/40 bg-ink-900 text-live' : 'border-line bg-ink-900 text-hi'
              }`}
              role="status"
            >
              {toast.text}
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* Control dock: clock, bid, pass and the latest calls */}
      {player && current && (
        <div className="sticky bottom-0 z-20 border-t border-white/10 bg-ink-950/80 backdrop-blur-xl">
          <div className="mx-auto grid max-w-7xl gap-4 px-4 py-4 xl:grid-cols-[minmax(0,1fr)_340px]">
            <div>
              <div className="flex items-center gap-3">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className={`h-full rounded-full transition-[width] duration-100 ${
                      clockPct > 45 ? 'bg-gold' : clockPct > 20 ? 'bg-gold-deep' : 'bg-live'
                    }`}
                    style={{ width: `${phase === 'LOT' ? clockPct : 0}%` }}
                  />
                </div>
                <span className={`num w-8 text-right text-sm font-bold ${secondsLeft <= 2 ? 'text-live' : 'text-mid'}`}>
                  {phase === 'LOT' ? `${secondsLeft}s` : ''}
                </span>
                <span className={`display w-36 text-right text-2xl ${game.callout ? 'text-live' : 'text-transparent'}`} aria-live="polite">
                  {game.callout ?? '·'}
                </span>
              </div>

              <div className="mt-3 flex gap-3">
                <button
                  onClick={bid}
                  disabled={Boolean(blocker) || paused}
                  className={`flex h-16 flex-1 items-center justify-center gap-3 rounded-card text-xl font-extrabold uppercase tracking-wide transition-[transform,background-color] duration-150 enabled:active:scale-[0.98] sm:text-2xl ${
                    blocker || paused
                      ? 'cursor-not-allowed border border-line bg-ink-800 text-base normal-case tracking-normal text-mid sm:text-base'
                      : userLeads
                        ? 'bg-gold/90 text-ink-950'
                        : 'bg-gold text-ink-950 shadow-lift hover:bg-gold-soft'
                  }`}
                >
                  {blocker ? (
                    blocker
                  ) : (
                    <>
                      <Gavel className="h-6 w-6" /> Bid {formatLakhs(game.nextAmount)}
                    </>
                  )}
                </button>
                <Button
                  variant="ghost"
                  className="h-16 w-24 sm:w-36"
                  icon={<SkipForward className="h-4 w-4" />}
                  onClick={pass}
                  disabled={phase !== 'LOT' || userLeads || paused}
                  title="Not interested in this player: the result appears at once"
                >
                  Pass
                </Button>
                <button
                  onClick={() => setConfirmSkip(true)}
                  disabled={phase !== 'LOT' || paused || !setInfo}
                  title="Skip the rest of this set: your team sits it out"
                  aria-label="Skip the rest of this set"
                  className="inline-flex h-16 w-12 shrink-0 items-center justify-center rounded-ctl border border-line bg-white/[0.04] text-hi transition-colors duration-150 hover:bg-white/[0.08] disabled:pointer-events-none disabled:opacity-40 sm:w-32 sm:gap-2"
                >
                  <ChevronsRight className="h-4 w-4" />
                  <span className="hidden sm:inline">Skip set</span>
                </button>
              </div>
              <p className="mt-2 text-center text-2xs text-lo">
                <kbd className="rounded bg-white/[0.08] px-1 text-mid">Space</kbd> bid ·{' '}
                <kbd className="rounded bg-white/[0.08] px-1 text-mid">P</kbd> pass ·{' '}
                <kbd className="rounded bg-white/[0.08] px-1 text-mid">Shift+S</kbd> skip set ·{' '}
                <kbd className="rounded bg-white/[0.08] px-1 text-mid">Esc</kbd> pause
              </p>
            </div>

            {/* Latest calls, wide screens only (phones use the feed drawer) */}
            <div className="hidden xl:block">
              <p className="eyebrow mb-2">Latest</p>
              <ul className="space-y-1.5">
                {feed.slice(0, 4).map((e, i) => (
                  <FeedLine key={`${e.at}-${i}`} e={e} game={game} />
                ))}
                {feed.length === 0 && <li className="text-xs text-lo">Waiting for the first bid…</li>}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* SOLD / UNSOLD between lots: the same moment the presenter shows (at 3x only your own buys
          and the player you passed on, the break is too short for every lot) */}
      <AnimatePresence>
        {phase === 'BREAK' && lastResult && (!turbo || userWon || lastResult.lot.player.id === passedLotId) && (
          <HammerMoment
            key={`${lastResult.lot.player.id}-${lastResult.lot.round}`}
            player={stagePlayer(lastResult.lot, game)}
            team={resultTeam ? stageTeam(resultTeam) : undefined}
            price={lastResult.price ?? undefined}
            unsold={!lastResult.team}
            label={userWon ? 'Yours' : undefined}
          />
        )}
      </AnimatePresence>

      {/* Paused */}
      {paused && !confirmQuit && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-ink-950/70">
          <div className="glass rounded-card px-10 py-8 text-center">
            <p className="display text-5xl text-hi">Paused</p>
            <Button variant="primary" className="mt-5" size="lg" icon={<Play className="h-4 w-4" />} onClick={() => setPaused(false)}>
              Resume
            </Button>
          </div>
        </div>
      )}

      <Modal
        open={confirmQuit}
        onClose={() => setConfirmQuit(false)}
        title="Leave this auction?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmQuit(false)}>Keep playing</Button>
            <Button variant="danger" onClick={onQuit}>Leave</Button>
          </>
        }
      >
        <p className="text-sm text-mid">The game in progress will be lost. It stays paused until you choose.</p>
      </Modal>

      <Modal
        open={confirmSkip}
        onClose={() => setConfirmSkip(false)}
        title="Skip the rest of this set?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirmSkip(false)}>Keep playing</Button>
            <Button variant="primary" icon={<ChevronsRight className="h-4 w-4" />} onClick={skipSet}>
              Skip set
            </Button>
          </>
        }
      >
        <p className="text-sm text-mid">
          {setInfo ? (
            <>
              <span className="font-semibold text-hi">{setInfo.name}</span> — {setLeft} of{' '}
              {setInfo.lots.length} players left. They will be auctioned at once, without you.
            </>
          ) : (
            'Every player left in this set will be auctioned at once, without you.'
          )}{' '}
          Your team will not bid on any of them: you get a summary of who went where, and the next set starts right
          after.
        </p>
      </Modal>

      <Modal
        open={setSummary !== null}
        onClose={() => setSetSummary(null)}
        width="max-w-lg"
        title={setSummary ? `Set ${setSummary.number} · ${setSummary.name}` : 'Set skipped'}
        footer={
          <Button variant="primary" onClick={() => setSetSummary(null)}>
            Carry on
          </Button>
        }
      >
        {setSummary && <SetSummaryBody summary={setSummary} game={game} />}
      </Modal>

      <Modal
        open={drawer !== null}
        onClose={() => setDrawer(null)}
        variant="drawer"
        footer={
          drawer === 'set' ? (
            <Button
              variant="ghost"
              icon={<ChevronsRight className="h-4 w-4" />}
              onClick={() => { setDrawer(null); setConfirmSkip(true); }}
              disabled={phase !== 'LOT' || !setInfo}
            >
              Skip the rest of this set
            </Button>
          ) : undefined
        }
        title={
          <Segmented
            value={drawer ?? 'squad'}
            onChange={setDrawer}
            options={[
              { value: 'squad', label: 'My squad' },
              { value: 'teams', label: 'All teams' },
              { value: 'set', label: 'Set', count: setLeft },
              { value: 'feed', label: 'Feed' },
            ]}
          />
        }
      >
        {drawer === 'squad' && <SquadPanel team={user} />}
        {drawer === 'teams' && <TeamsPanel game={game} />}
        {drawer === 'set' && <SetPanel game={game} />}
        {drawer === 'feed' && (
          <ul className="space-y-2">
            {feed.map((e, i) => (
              <FeedLine key={`${e.at}-${i}`} e={e} game={game} />
            ))}
            {feed.length === 0 && <li className="text-sm text-lo">Waiting for the first bid…</li>}
          </ul>
        )}
      </Modal>
    </div>
  );
}

function FeedLine({ e, game }: { e: GameEvent; game: AuctionGame }) {
  const me = game.config.userTeam;
  if (e.kind === 'BID') {
    const t = game.team(e.team);
    return (
      <li className={`flex items-center gap-2 text-sm ${e.team === me ? 'text-gold' : 'text-mid'}`}>
        <Crest team={t} className="h-5 w-5" />
        <span className="font-semibold">{e.team}</span>
        <span className="text-lo">bids</span>
        <span className="num ml-auto font-semibold">{formatLakhs(e.amount)}</span>
      </li>
    );
  }
  if (e.kind === 'SOLD') {
    const t = game.team(e.team);
    return (
      <li
        style={teamStyle(t.info.color)}
        className={`flex items-center gap-2 rounded-ctl border px-2.5 py-1.5 text-sm ${e.team === me ? 'border-gold/40 bg-gold/10' : 'border-team/25 bg-team/10'}`}
      >
        <span className="text-2xs font-bold uppercase tracking-wider text-team">Sold</span>
        <span className="min-w-0 flex-1 truncate text-hi">{e.player}</span>
        <Crest team={t} className="h-5 w-5" />
        <span className="num font-semibold text-gold">{formatLakhs(e.amount)}</span>
      </li>
    );
  }
  if (e.kind === 'UNSOLD') {
    return (
      <li className="flex items-center gap-2 rounded-ctl border border-line px-2.5 py-1.5 text-sm">
        <span className="text-2xs font-bold uppercase tracking-wider text-unsold">Unsold</span>
        <span className="min-w-0 flex-1 truncate text-mid">{e.player}</span>
      </li>
    );
  }
  if (e.kind === 'ROUND2') {
    return <li className="text-sm text-gold/80">{e.count} unsold players come back for one more round</li>;
  }
  return null;
}

function SquadPanel({ team }: { team: TeamState }) {
  const count = (r: Role) => team.squad.filter(e => e.player.role === r).length;
  return (
    <div style={teamStyle(team.info.color)}>
      <div className="flex items-center gap-3">
        <Crest team={team} className="h-10 w-10" />
        <h2 className="display text-3xl text-hi">{team.info.name}</h2>
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {[
          ['Purse left', <Money key="p" lakhs={team.purse} className="text-gold" />],
          ['Spent', <Money key="s" lakhs={team.startingPurse - team.purse} />],
          ['Overseas', `${overseasCount(team)}/${MAX_OVERSEAS}`],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded-ctl border border-line bg-white/[0.03] p-3">
            <p className="eyebrow">{label}</p>
            <p className="num mt-1 font-bold text-hi">{value}</p>
          </div>
        ))}
      </div>
      <div className="mt-3 flex gap-2 text-xs">
        {ROLES.map(r => (
          <span key={r} className="flex-1 rounded-ctl bg-white/[0.04] py-1.5 text-center text-lo">
            {ROLE_SHORT[r]} <b className="num text-hi">{count(r)}</b>
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-lo">
        {team.squad.length}/{MAX_SQUAD} players · need at least {team.minSquad}, with a keeper and 5+ bowling options in the XI.
      </p>
      <ul className="mt-4 divide-y divide-line text-sm">
        {[...team.squad].reverse().map(e => (
          <li key={e.player.id} className="flex items-center justify-between gap-2 py-2">
            <span className="min-w-0 truncate text-hi">
              <span className="mr-1.5 text-2xs font-bold text-lo">{ROLE_SHORT[e.player.role]}</span>
              {e.player.name}
              {e.player.overseas && <span className="ml-1.5 text-2xs text-lo">OS</span>}
            </span>
            <span className="whitespace-nowrap text-xs text-lo">
              <span className="num">{e.player.rating}</span> ·{' '}
              {e.price === null ? 'Retained' : <b className="num text-gold">{formatLakhs(e.price)}</b>}
            </span>
          </li>
        ))}
        {team.squad.length === 0 && <li className="py-4 text-lo">No players yet. Start bidding.</li>}
      </ul>
    </div>
  );
}

function TeamsPanel({ game }: { game: AuctionGame }) {
  const teams = [...game.teams].sort((a, b) => b.purse - a.purse);
  const most = Math.max(...teams.map(t => t.startingPurse));
  return (
    <div>
      <p className="mb-3 text-xs text-lo">Most money left first</p>
      <ul className="space-y-2">
        {teams.map(t => (
          <li
            key={t.info.code}
            style={teamStyle(t.info.color)}
            className={`rounded-ctl border p-3 ${t.isUser ? 'border-gold/50 bg-gold/[0.06]' : 'border-line bg-white/[0.03]'} ${
              game.current?.leader === t.info.code ? 'ring-1 ring-team' : ''
            }`}
          >
            <div className="flex items-center gap-2">
              <Crest team={t} className="h-7 w-7" />
              <span className="flex-1 truncate text-sm text-mid">{t.info.name}</span>
              <Money lakhs={t.purse} className="font-bold text-hi" />
            </div>
            <Meter value={t.purse / most} tone="team" className="mt-2" />
            <p className="num mt-1.5 text-2xs text-lo">
              {t.squad.length}/{MAX_SQUAD} players · {overseasCount(t)}/{MAX_OVERSEAS} overseas
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Everyone in the set on the block, with what each one went for */
function SetPanel({ game }: { game: AuctionGame }) {
  const setInfo = game.currentSet();
  const me = game.config.userTeam;
  if (!setInfo) return <p className="text-sm text-lo">No set on the block yet.</p>;
  const left = setInfo.lots.length - setInfo.done;
  return (
    <div>
      <div className="flex items-center gap-2">
        <h2 className="display text-2xl text-hi">Set {setInfo.number}</h2>
        {setInfo.round === 2 && <Pill tone="unsold">Unsold round</Pill>}
      </div>
      <p className="mt-1 text-sm text-mid">{setInfo.name}</p>
      <p className="num mt-1 text-xs text-lo">
        Lot {Math.min(game.lotIndex + 1, game.lots.length)} of {game.lots.length} ·{' '}
        {setInfo.done} of {setInfo.lots.length} auctioned · {left} left
      </p>
      <ul className="mt-4 divide-y divide-line text-sm">
        {setInfo.lots.map(lot => {
          const result = game.resultFor(lot);
          const bought = result?.team ? game.team(result.team) : null;
          const live = game.current?.lot === lot && game.phase === 'LOT';
          return (
            <li
              key={`${lot.player.id}-${lot.round}`}
              className={`flex items-center gap-2 py-2 ${live ? 'rounded-ctl border border-gold/40 bg-gold/[0.07] px-2' : ''}`}
            >
              <span className="w-8 shrink-0 text-2xs font-bold text-lo">{ROLE_SHORT[lot.player.role]}</span>
              <span className="min-w-0 flex-1 truncate text-hi">
                {lot.player.name}
                {lot.player.overseas && <span className="ml-1.5 text-2xs text-lo">OS</span>}
                <span className="num ml-1.5 text-2xs text-lo">{lot.player.rating}</span>
              </span>
              {bought ? (
                <>
                  <span className="min-w-0 flex-1 truncate text-right text-xs text-hi">{bought.info.code}</span>
                  <span className={`num text-xs ${result!.team === me ? 'font-bold text-gold' : 'text-mid'}`}>
                    {formatLakhs(result!.price!)}
                  </span>
                  <Crest team={bought} className="h-5 w-5" />
                </>
              ) : result ? (
                <span className="text-2xs font-bold uppercase tracking-wider text-unsold">Unsold</span>
              ) : live ? (
                <Pill tone="gold">On the block</Pill>
              ) : (
                <span className="num text-xs text-lo">—</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** The result of a set the user skipped */
function SetSummaryBody({ summary, game }: { summary: SetSummary; game: AuctionGame }) {
  const me = game.config.userTeam;
  return (
    <div>
      <div className="flex flex-wrap items-center gap-2">
        <Pill tone="ok">{summary.sold.length} sold</Pill>
        <Pill tone="unsold">{summary.unsold.length} unsold</Pill>
        <span className="ml-auto text-xs text-lo">Your team sat this set out</span>
      </div>
      <ul className="mt-4 divide-y divide-line text-sm">
        {[...summary.sold.map(r => ({ lot: r.lot, result: r })), ...summary.unsold.map(lot => ({ lot, result: null }))]
          .sort((a, b) => summary.total === 0 ? 0 : game.lots.indexOf(a.lot) - game.lots.indexOf(b.lot))
          .map(({ lot, result }) => {
          const team = result?.team ? game.team(result.team) : null;
          return (
            <li key={`${lot.player.id}-${lot.round}`} className="flex items-center gap-2 py-2">
              <span className="w-8 shrink-0 text-2xs font-bold text-lo">{ROLE_SHORT[lot.player.role]}</span>
              <span className="min-w-0 flex-1 truncate text-hi">{lot.player.name}</span>
              {result && team ? (
                <>
                  <span className="text-xs text-mid">{team.info.code}</span>
                  <span className={`num text-xs ${result.team === me ? 'font-bold text-gold' : 'text-mid'}`}>
                    {formatLakhs(result.price!)}
                  </span>
                  <Crest team={team} className="h-5 w-5" />
                </>
              ) : (
                <span className="text-2xs font-bold uppercase tracking-wider text-unsold">Unsold</span>
              )}
            </li>
          );
        })}
        {summary.total === 0 && <li className="py-3 text-lo">Nobody was left in this set.</li>}
      </ul>
    </div>
  );
}
