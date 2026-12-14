import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronDown, Gavel, LogOut } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { useAuctionSync } from '../hooks/useAuctionSync';
import { MAX_SQUAD_SIZE, MAX_OVERSEAS, isOverseas } from '../store/useAuctionStore';
import { BidTicker, Button, EmptyState, IconButton, LiveDot, Meter, Money, Pill, PlayerPortrait, RolePill, Segmented, TeamCrest } from '../components/ui';
import { teamStyle } from '../lib/teamColor';
import { formatMoney } from '../lib/format';

type Tab = 'squad' | 'teams';

/**
 * The screen a franchise's phone shows: the player under the hammer, the live bid,
 * and one thumb-sized button to raise it by the next IPL increment.
 */
export default function TeamPanel() {
  const { user, logout } = useRole();
  const navigate = useNavigate();
  const {
    players,
    teams,
    currentPlayer,
    currentBid,
    currentBidder,
    auctionPaused,
    status,
    connected,
    loaded,
    loadError,
    lastResult,
    clearLastResult,
    placeBid,
    getNextBidIncrement,
  } = useAuctionSync();

  const [bidding, setBidding] = useState(false);
  const [message, setMessage] = useState<{ kind: 'error' | 'info'; text: string } | null>(null);
  const [tab, setTab] = useState<Tab>('squad');
  const [listOpen, setListOpen] = useState(false);

  const team = teams.find(t => t.shortName === user?.teamCode);
  const leader = currentBidder ? teams.find(t => t.id === currentBidder) : undefined;
  const leading = Boolean(team && currentBidder === team.id);

  const squad = useMemo(
    () => (team ? players.filter(p => p.teamId === team.id && p.sold) : []),
    [players, team]
  );
  const bought = squad.filter(p => !p.retained);
  const squadFull = squad.length >= MAX_SQUAD_SIZE;
  const overseasCount = squad.filter(isOverseas).length;
  const overseasFull = Boolean(currentPlayer && isOverseas(currentPlayer) && overseasCount >= MAX_OVERSEAS);

  // Next valid bid: the opening price if nobody has bid yet, otherwise one IPL increment higher
  const nextBid = currentPlayer
    ? currentBidder
      ? currentBid + getNextBidIncrement(currentBid)
      : Math.max(currentPlayer.basePrice, currentBid)
    : 0;

  const blockReason = !connected
    ? 'Reconnecting…'
    : !currentPlayer
      ? 'Waiting for the next player'
      : auctionPaused
        ? 'Auction paused'
        : leading
          ? 'You hold the highest bid'
          : squadFull
            ? `Squad full (${MAX_SQUAD_SIZE} players)`
            : overseasFull
              ? `Overseas limit reached (${MAX_OVERSEAS})`
              : team && team.purse < nextBid
                ? 'Not enough purse left'
                : null;

  // Clear stale messages when a new player comes up
  useEffect(() => setMessage(null), [currentPlayer?.id]);

  // Buzz the phone when another team takes the bid off us
  const wasLeading = useRef(false);
  useEffect(() => {
    if (wasLeading.current && !leading && currentBidder) navigator.vibrate?.([120, 60, 120]);
    wasLeading.current = leading;
  }, [leading, currentBidder]);
  useEffect(() => { wasLeading.current = false; }, [currentPlayer?.id]);

  // SOLD / UNSOLD card for 5 seconds
  useEffect(() => {
    if (!lastResult) return;
    const timer = setTimeout(clearLastResult, 5000);
    return () => clearTimeout(timer);
  }, [lastResult, clearLastResult]);

  const handleBid = async () => {
    if (!team || blockReason || bidding) return;
    setBidding(true);
    setMessage(null);
    const result = await placeBid(team.id, nextBid);
    setBidding(false);
    if (!result.success) {
      // Most failures are a race: another team bid the same amount a moment earlier
      setMessage({
        kind: 'error',
        text: /too low|opening bid/i.test(result.message)
          ? 'Another team got that bid in first. Try the new price.'
          : result.message,
      });
    }
  };

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  if (!team) {
    return (
      <div className="stage grain flex min-h-screen items-center justify-center p-6">
        <EmptyState
          title={loadError ? 'Can’t reach the auction' : loaded ? 'Team not found' : 'Connecting…'}
          body={loadError ? loadError : loaded ? `There is no team with the code ${user?.teamCode}.` : 'Joining the auction room.'}
          action={<Button variant="ghost" onClick={handleLogout}>Back to sign in</Button>}
        />
      </div>
    );
  }

  const resultPlayer = lastResult ? players.find(p => p.id === lastResult.playerId) : undefined;
  const resultTeam = lastResult?.teamId ? teams.find(t => t.id === lastResult.teamId) : undefined;
  const weWon = lastResult?.type === 'SOLD' && lastResult.teamId === team.id;
  const purseUsed = team.startingPurse > 0 ? 1 - team.purse / team.startingPurse : 0;

  return (
    <div className="stage grain min-h-screen pb-10" style={teamStyle(team.color)}>
      {/* Team band: who we are and what we have left */}
      <header className="sticky top-0 z-20 border-b border-white/10 bg-ink-950/75 backdrop-blur-xl">
        <div className="h-1 bg-team" />
        <div className="mx-auto flex max-w-xl items-center gap-3 px-4 py-3">
          <TeamCrest logo={team.logo} shortName={team.shortName} color={team.color} className="h-11 w-11" />
          <div className="min-w-0 flex-1">
            <p className="display text-2xl leading-none text-hi">{team.shortName}</p>
            <p className="truncate text-xs text-lo">{team.name}</p>
          </div>
          {connected ? <LiveDot /> : <Pill tone="live">Offline</Pill>}
          <IconButton label="Sign out" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
          </IconButton>
        </div>
        <div className="mx-auto grid max-w-xl grid-cols-2 gap-px border-t border-line bg-line">
          <div className="bg-ink-950/90 px-4 py-2.5">
            <p className="eyebrow">Purse left</p>
            <Money lakhs={team.purse} className="display text-2xl text-gold" />
            <Meter value={purseUsed} className="mt-1.5" tone="team" />
          </div>
          <div className="bg-ink-950/90 px-4 py-2.5">
            <p className="eyebrow">Squad · overseas</p>
            <p className="display text-2xl text-hi">
              {squad.length}<span className="text-lo">/{MAX_SQUAD_SIZE}</span>
              <span className="ml-2 text-lg text-mid">{overseasCount}<span className="text-lo">/{MAX_OVERSEAS} OS</span></span>
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-xl space-y-4 px-4 pt-4">
        {/* The player under the hammer */}
        {currentPlayer ? (
          <section className="surface overflow-hidden">
            <div className="flex gap-4 p-4">
              <PlayerPortrait
                name={currentPlayer.name}
                image={currentPlayer.image}
                className="h-28 w-24 shrink-0 rounded-ctl"
                initialsClassName="text-3xl"
              />
              <div className="min-w-0 flex-1">
                <p className="eyebrow truncate text-gold">{currentPlayer.setName}</p>
                <h1 className="display mt-1 text-[clamp(1.75rem,8vw,2.5rem)] leading-[0.9] text-hi">{currentPlayer.name}</h1>
                <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-mid">
                  <RolePill role={currentPlayer.role} />
                  <span>{currentPlayer.nationality}</span>
                  {isOverseas(currentPlayer) && <Pill>OS</Pill>}
                  {currentPlayer.age ? <span>· {currentPlayer.age}y</span> : null}
                </div>
                <p className="mt-1.5 text-xs text-lo">
                  Base <Money lakhs={currentPlayer.basePrice} className="text-mid" /> · Rating {currentPlayer.points}
                </p>
              </div>
            </div>

            {/* Live bid */}
            <div
              className={`relative border-t px-4 py-4 transition-colors ${
                leading ? 'border-team/50 bg-team/[0.12]' : 'border-line bg-black/20'
              }`}
            >
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="eyebrow">{currentBidder ? 'Current bid' : 'Opens at'}</p>
                  <BidTicker lakhs={currentBidder ? currentBid : nextBid} className="display text-6xl text-gold" />
                </div>
                <div className="pb-2 text-right">
                  {leading ? (
                    <Pill tone="team">You lead</Pill>
                  ) : leader ? (
                    <div className="flex items-center gap-2" style={teamStyle(leader.color)}>
                      <span className="text-xs text-lo">Held by</span>
                      <TeamCrest logo={leader.logo} shortName={leader.shortName} color={leader.color} className="h-8 w-8" />
                      <span className="display text-xl text-team">{leader.shortName}</span>
                    </div>
                  ) : (
                    <span className="text-xs text-lo">No bids yet</span>
                  )}
                </div>
              </div>
            </div>
          </section>
        ) : (
          <section className="surface px-6 py-12 text-center">
            <div className="mx-auto h-px w-12 bg-gradient-to-r from-transparent via-gold to-transparent" />
            <p className="display mt-5 text-4xl text-hi">
              {status === 'COMPLETED' ? 'Auction over' : auctionPaused ? 'Auction paused' : 'Waiting for the hammer'}
            </p>
            <p className="mt-2 text-sm text-mid">The next player appears here on their own.</p>
          </section>
        )}

        {/* The one button that matters */}
        {currentPlayer && (
          <div className="sticky bottom-3 z-10">
            <button
              onClick={handleBid}
              disabled={Boolean(blockReason) || bidding}
              className={`flex h-20 w-full items-center justify-center gap-3 rounded-card text-xl font-extrabold uppercase tracking-wide shadow-lift transition-[transform,background-color] duration-150 active:scale-[0.98] ${
                blockReason
                  ? 'cursor-not-allowed border border-line bg-ink-800 text-mid'
                  : 'bg-gold text-ink-950 hover:bg-gold-soft'
              }`}
            >
              {blockReason ? (
                <span className="text-base normal-case tracking-normal">{blockReason}</span>
              ) : bidding ? (
                'Bidding…'
              ) : (
                <>
                  <Gavel className="h-6 w-6" />
                  Bid {formatMoney(nextBid)}
                </>
              )}
            </button>
            {message && (
              <p className={`mt-2 text-center text-sm ${message.kind === 'error' ? 'text-live' : 'text-mid'}`} role="alert">
                {message.text}
              </p>
            )}
          </div>
        )}

        {/* Squad and rivals, folded away so the bid stays in reach */}
        <section className="surface overflow-hidden">
          <button
            onClick={() => setListOpen(o => !o)}
            className="flex w-full items-center justify-between px-4 py-3.5 text-left"
            aria-expanded={listOpen}
          >
            <span className="eyebrow text-mid">Squad &amp; rivals</span>
            <ChevronDown className={`h-4 w-4 text-lo transition-transform ${listOpen ? 'rotate-180' : ''}`} />
          </button>
          {listOpen && (
            <div className="border-t border-line">
              <div className="p-3">
                <Segmented
                  value={tab}
                  onChange={setTab}
                  options={[
                    { value: 'squad', label: 'My squad', count: squad.length },
                    { value: 'teams', label: 'All teams' },
                  ]}
                  className="w-full"
                />
              </div>
              {tab === 'squad' ? (
                <ul className="scroll-thin max-h-[26rem] divide-y divide-line overflow-y-auto">
                  {[...bought, ...squad.filter(p => p.retained)].map(p => (
                    <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                      <PlayerPortrait name={p.name} image={p.image} className="h-9 w-9 shrink-0 rounded-full" initialsClassName="text-xs" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-hi">{p.name}</p>
                        <p className="text-xs text-lo">{p.role} · {p.nationality}</p>
                      </div>
                      {p.retained ? <Pill>Retained</Pill> : <Money lakhs={p.price || 0} className="text-sm font-semibold text-gold" />}
                    </li>
                  ))}
                  {squad.length === 0 && <li className="px-4 py-6 text-center text-sm text-lo">No players yet.</li>}
                </ul>
              ) : (
                <ul className="divide-y divide-line">
                  {[...teams].sort((a, b) => b.purse - a.purse).map(t => {
                    const count = players.filter(p => p.teamId === t.id && p.sold).length;
                    return (
                      <li
                        key={t.id}
                        style={teamStyle(t.color)}
                        className={`flex items-center gap-3 px-4 py-2.5 ${t.id === team.id ? 'bg-team/10' : ''}`}
                      >
                        <TeamCrest logo={t.logo} shortName={t.shortName} color={t.color} className="h-8 w-8" />
                        <span className="w-12 text-sm font-bold text-hi">{t.shortName}</span>
                        <span className="num flex-1 text-xs text-lo">{count}/{MAX_SQUAD_SIZE}</span>
                        <Money lakhs={t.purse} className="text-sm font-semibold text-hi" />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          )}
        </section>
      </main>

      {/* SOLD / UNSOLD card */}
      <AnimatePresence>
        {lastResult && resultPlayer && (
          <motion.div
            key={lastResult.playerId}
            className="fixed inset-0 z-50 flex items-center justify-center bg-ink-950/80 p-6"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={clearLastResult}
            style={teamStyle(resultTeam?.color)}
          >
            <motion.div
              initial={{ y: 24, scale: 0.96 }}
              animate={{ y: 0, scale: 1 }}
              className={`glass w-full max-w-sm overflow-hidden rounded-card text-center ${
                lastResult.type === 'UNSOLD' ? '' : 'ring-1 ring-team/50'
              }`}
            >
              <div className={`h-1.5 ${lastResult.type === 'UNSOLD' ? 'bg-unsold' : weWon ? 'bg-gold' : 'bg-team'}`} />
              <div className="p-6">
                <PlayerPortrait
                  name={resultPlayer.name}
                  image={resultPlayer.image}
                  className="mx-auto h-28 w-24 rounded-ctl"
                  initialsClassName="text-3xl"
                />
                <p className={`display mt-4 text-6xl ${lastResult.type === 'UNSOLD' ? 'text-unsold' : weWon ? 'text-gold' : 'text-team'}`}>
                  {lastResult.type === 'UNSOLD' ? 'Unsold' : weWon ? 'Yours' : 'Sold'}
                </p>
                <p className="mt-1 text-lg font-semibold text-hi">{resultPlayer.name}</p>
                {lastResult.type === 'SOLD' && (
                  <p className="mt-1 text-sm text-mid">
                    to <span className="font-bold text-team">{resultTeam?.shortName}</span> for{' '}
                    <Money lakhs={lastResult.price || 0} className="font-bold text-gold" />
                  </p>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
