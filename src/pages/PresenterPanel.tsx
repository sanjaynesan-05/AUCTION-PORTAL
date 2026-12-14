import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { LogOut } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { useAuctionSync } from '../hooks/useAuctionSync';
import { teamStyle } from '../lib/teamColor';
import { IconButton, LiveDot, Pill, TeamCrest } from '../components/ui';
import { Stage } from '../components/broadcast/Stage';
import { HammerMoment } from '../components/broadcast/HammerMoment';
import { PurseRail } from '../components/broadcast/PurseRail';

/** The screen the room watches (projector / TV, designed for 1920×1080). */
export default function PresenterPanel() {
  const { logout } = useRole();
  const navigate = useNavigate();
  const {
    currentPlayer,
    teams,
    players,
    auctionStarted,
    auctionPaused,
    currentBid,
    currentBidder,
    currentSetName,
    lastResult,
    clearLastResult,
    connected,
    mode,
  } = useAuctionSync();

  // Live clock in the header
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  // SOLD / UNSOLD moment: driven by the backend's WebSocket events, shown for 5 seconds
  useEffect(() => {
    if (!lastResult) return;
    const timer = setTimeout(clearLastResult, 5000);
    return () => clearTimeout(timer);
  }, [lastResult, clearLastResult]);

  const resultPlayer = lastResult ? players.find((p) => p.id === lastResult.playerId) : undefined;
  const resultTeam = lastResult?.teamId ? teams.find((t) => t.id === lastResult.teamId) : undefined;
  const leader = teams.find((t) => t.id === currentBidder);
  const remaining = players.filter((p) => !p.sold && !p.retained).length;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="stage grain flex min-h-screen flex-col overflow-hidden" style={teamStyle(leader?.primaryColor || leader?.color)}>
      {/* Top bar: glass over the stage */}
      <header className="glass z-30 flex h-16 shrink-0 items-center justify-between gap-6 rounded-none px-8">
        <div className="flex items-baseline gap-5">
          <span className="display-wide text-base text-hi">{mode === 'MEGA' ? 'IPL Mega Auction' : 'IPL 2027 Auction'}</span>
          {currentSetName && <span className="eyebrow hidden text-mid md:inline">{currentSetName}</span>}
        </div>
        <div className="flex items-center gap-6">
          {auctionPaused && <Pill tone="live">Paused</Pill>}
          {connected ? <LiveDot /> : <LiveDot label="Reconnecting" className="text-unsold" />}
          <span className="num text-sm font-semibold tracking-[0.12em] text-mid">
            {now.toLocaleTimeString('en-GB', { hour12: false })}
          </span>
          <IconButton label="Sign out" onClick={handleLogout}>
            <LogOut className="h-4 w-4" />
          </IconButton>
        </div>
      </header>

      <main className="relative flex flex-1 items-center px-8 py-10 lg:px-14">
        <AnimatePresence mode="wait">
          {currentPlayer ? (
            <Stage key={currentPlayer.id} player={currentPlayer} bid={currentBid} leader={leader} paused={auctionPaused} />
          ) : (
            <motion.div
              key={auctionStarted ? 'between' : 'idle'}
              className="mx-auto flex max-w-5xl flex-col items-center text-center"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
            >
              <div className="mb-8 h-px w-24 bg-gradient-to-r from-transparent via-gold to-transparent" />
              <h1 className="display text-[clamp(4rem,9vw,9.5rem)] text-hi">
                {auctionStarted ? 'Next player' : 'Auction room ready'}
              </h1>
              <p className="display-wide mt-6 text-base text-mid">
                {auctionStarted
                  ? 'Coming up shortly'
                  : teams.length
                    ? `${remaining} players · ${teams.length} franchises`
                    : 'Connecting to the auction'}
              </p>
              <div className="mt-14 flex flex-wrap justify-center gap-6 opacity-80">
                {teams.map((t) => (
                  <TeamCrest key={t.id} logo={t.logo} shortName={t.shortName} color={t.primaryColor || t.color} className="h-14 w-14 text-sm" />
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Paused: a calm bar across the stage rather than a blinking pill */}
        <AnimatePresence>
          {auctionPaused && currentPlayer && (
            <motion.div
              className="pointer-events-none absolute inset-x-0 top-1/2 z-20 -translate-y-1/2"
              initial={{ opacity: 0, scaleX: 0.6 }}
              animate={{ opacity: 1, scaleX: 1 }}
              exit={{ opacity: 0 }}
            >
              <div className="glass mx-auto w-fit rounded-ctl px-14 py-5">
                <p className="display text-6xl tracking-wide text-hi">Auction paused</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <PurseRail teams={teams} players={players} leaderId={currentBidder} />

      <AnimatePresence>
        {lastResult && resultPlayer && (
          <HammerMoment
            key={lastResult.at}
            player={resultPlayer}
            team={resultTeam}
            price={lastResult.price}
            unsold={lastResult.type === 'UNSOLD'}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
