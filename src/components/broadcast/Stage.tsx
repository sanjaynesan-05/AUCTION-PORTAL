import { motion, AnimatePresence } from 'framer-motion';
import { BidTicker, GlassPanel, LiveDot, Money, Pill, PlayerPortrait, TeamCrest } from '../ui';
import { onTeamText } from '../../lib/teamColor';
import { isOverseas, type Player, type Team } from '../../store/useAuctionStore';

interface StageProps {
  player: Player;
  bid: number;
  leader?: Team;
  paused: boolean;
  /** Smaller sizing for a page that also has controls (the simulator) */
  compact?: boolean;
}

function Spec({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="eyebrow text-xs">{label}</p>
      <div className="mt-1.5 truncate text-[clamp(1.1rem,1.6vw,1.6rem)] font-medium text-hi">{children}</div>
    </div>
  );
}

/** The player on stage: portrait, broadcast name band, specs and the live bid. */
export function Stage({ player, bid, leader, paused, compact = false }: StageProps) {
  const opening = !leader;
  return (
    <motion.div
      key={player.id}
      initial={{ opacity: 0, y: 24 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.2, 0.8, 0.2, 1] }}
      className={`mx-auto grid w-full items-center transition-[filter,opacity] duration-swing ${compact ? 'max-w-6xl gap-8 md:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]' : 'max-w-[1680px] gap-10 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] xl:gap-16'}
        ${paused ? 'opacity-50 saturate-50' : ''}`}
    >
      {/* Portrait, cut on a slight skew with the bidding team's light behind it */}
      <div className={`relative mx-auto w-full ${compact ? 'max-w-[300px]' : 'max-w-[560px]'}`}>
        <div className="absolute -inset-6 -z-10 rounded-[40%] bg-team/25 blur-3xl transition-colors duration-swing" />
        <PlayerPortrait
          name={player.name}
          image={player.image}
          className="aspect-[4/5] w-full [clip-path:polygon(7%_0,100%_0,93%_100%,0_100%)]"
          initialsClassName="text-[clamp(6rem,12vw,12rem)]"
        />
        <div className="absolute bottom-0 left-[3%] right-[10%] h-1 bg-team transition-colors duration-swing" />
      </div>

      <div className={`min-w-0 ${compact ? 'space-y-5' : 'space-y-8'}`}>
        <div className="space-y-4">
          <p className="eyebrow text-mid">
            Set {player.setNumber} · {player.setName}
          </p>
          <div
            className="band inline-flex max-w-full bg-team px-7 py-2.5 transition-colors duration-swing"
            style={{ color: leader ? onTeamText(leader.primaryColor || leader.color) : '#07080B' }}
          >
            {/* Long names step down in size instead of being cut off */}
            <h1 className="display break-words" style={{ fontSize: `clamp(2.25rem, ${Math.min(compact ? 4.8 : 6.4, (compact ? 70 : 100) / Math.max(player.name.length, 1))}vw, ${compact ? 5 : 7.5}rem)` }}>
              {player.name}
            </h1>
          </div>
        </div>

        <div className="grid max-w-3xl grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-4">
          <Spec label="Role">{player.role}</Spec>
          <Spec label="Nation">
            <span className="inline-flex items-center gap-2">
              {player.nationality}
              {isOverseas(player) && <Pill tone="neutral">OS</Pill>}
            </span>
          </Spec>
          <Spec label="Age">{player.age ?? '—'}</Spec>
          <Spec label="Base price"><Money lakhs={player.basePrice} unitClassName="ml-1 text-[0.75em] text-mid" /></Spec>
        </div>

        <GlassPanel padded={false} className="max-w-3xl overflow-hidden">
          <div className="flex items-center justify-between px-7 pt-6">
            <span className="eyebrow text-mid">{opening ? 'Opening bid' : 'Current bid'}</span>
            {paused ? <Pill tone="live">Paused</Pill> : <LiveDot />}
          </div>
          <BidTicker
            lakhs={bid || player.basePrice}
            className={`display px-7 pb-3 pt-1 text-gold ${compact ? 'text-[clamp(4.5rem,7.5vw,7.5rem)]' : 'text-[clamp(6rem,11vw,11.5rem)]'}`}
          />
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={leader?.id ?? 'none'}
              initial={{ opacity: 0, x: -24 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 24 }}
              transition={{ duration: 0.25 }}
              className={`flex items-center gap-4 border-t px-7 py-4 ${leader ? 'border-team/30 bg-team/15' : 'border-line'}`}
            >
              {leader ? (
                <>
                  <TeamCrest logo={leader.logo} shortName={leader.shortName} color={leader.primaryColor || leader.color} className="h-12 w-12 text-sm" />
                  <div className="min-w-0">
                    <p className="eyebrow">Leading</p>
                    <p className="display truncate text-4xl text-team">{leader.name}</p>
                  </div>
                </>
              ) : (
                <p className="display-wide py-3 text-sm text-lo">Waiting for the first paddle</p>
              )}
            </motion.div>
          </AnimatePresence>
        </GlassPanel>
      </div>
    </motion.div>
  );
}
