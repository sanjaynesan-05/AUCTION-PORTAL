import { motion, useReducedMotion } from 'framer-motion';
import { Money, PlayerPortrait, TeamCrest } from '../ui';
import { onTeamText, teamStyle } from '../../lib/teamColor';
import type { Player, Team } from '../../store/useAuctionStore';

interface HammerMomentProps {
  player: Player;
  team?: Team;
  price?: number;
  unsold: boolean;
  /** Headline in place of SOLD, e.g. "Yours" in the simulator */
  label?: string;
}

/**
 * The SOLD / UNSOLD moment: a full-width diagonal band slams across the stage.
 * SOLD is in the buying team's colour with the price in gold; UNSOLD is quiet grey.
 */
export function HammerMoment({ player, team, price, unsold, label }: HammerMomentProps) {
  const reduce = useReducedMotion();
  const color = team?.primaryColor || team?.color;
  const ink = unsold ? '#07080B' : onTeamText(color);

  return (
    <motion.div
      className="fixed inset-0 z-[100] flex items-center overflow-hidden"
      style={teamStyle(unsold ? '#8A8F9C' : color)}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      role="status"
      aria-live="assertive"
    >
      <div className="absolute inset-0 bg-ink-950/80 backdrop-blur-[3px]" />

      <motion.div
        className={`relative w-[120vw] shrink-0 ${unsold ? 'bg-unsold/90' : 'bg-team'}`}
        initial={reduce ? false : { x: '-120vw', skewY: -4 }}
        animate={{ x: '-10vw', skewY: -4 }}
        transition={{ type: 'spring', stiffness: 260, damping: 26, mass: 0.9 }}
      >
        {/* Gold edge lines on a sale */}
        {!unsold && (
          <>
            <div className="absolute inset-x-0 top-0 h-1.5 bg-gold" />
            <div className="absolute inset-x-0 bottom-0 h-1.5 bg-gold" />
          </>
        )}
        <div className="mx-auto flex max-w-[1500px] skew-y-[4deg] items-center gap-10 px-[10%] py-10 lg:py-14" style={{ color: ink }}>
          <PlayerPortrait
            name={player.name}
            image={player.image}
            className="hidden aspect-square w-[clamp(9rem,16vw,16rem)] rounded-card border-4 border-current/20 sm:block"
            initialsClassName="text-7xl"
          />
          <div className="min-w-0 flex-1">
            <motion.p
              className="display text-[clamp(5rem,13vw,13rem)] leading-[0.8]"
              initial={reduce ? false : { scale: 1.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ delay: 0.18, type: 'spring', stiffness: 420, damping: 22 }}
            >
              {unsold ? 'Unsold' : label ?? 'Sold'}
            </motion.p>
            <p className="display mt-3 break-words opacity-90" style={{ fontSize: `clamp(1.75rem, ${Math.min(4, 64 / Math.max(player.name.length, 1))}vw, 4rem)` }}>{player.name}</p>
            {!unsold && team && (
              <div className="mt-4 flex items-center gap-3">
                <TeamCrest logo={team.logo} shortName={team.shortName} color={color} inverse className="h-10 w-10 text-xs" />
                <span className="display-wide text-lg">{team.name}</span>
              </div>
            )}
            {unsold && <p className="display-wide mt-4 text-xl opacity-70">Goes back to the pool</p>}
          </div>
          {!unsold && price !== undefined && (
            <motion.div
              className="shrink-0 rounded-card bg-ink-950 px-8 py-6 text-right shadow-lift"
              initial={reduce ? false : { y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ delay: 0.35, type: 'spring', stiffness: 300, damping: 24 }}
            >
              <p className="eyebrow text-mid">Sold for</p>
              <Money lakhs={price} className="display mt-1 block text-[clamp(3.5rem,7vw,7rem)] text-gold" />
            </motion.div>
          )}
        </div>
      </motion.div>
    </motion.div>
  );
}
