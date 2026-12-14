// How the computer teams value players and behave in the room.
import type { Difficulty, Role, SimPlayer, TeamState } from './types';
import { MAX_OVERSEAS, MAX_SQUAD, MIN_BASE, overseasCount, type Rng } from './rules';

/** Market price for a rating before scaling to the money in the room (lakhs). */
export const rawValue = (rating: number) => 30 * Math.exp((rating - 60) / 10);

/** Squad shape for a 21-player squad; scaled to the team's target size. */
export const ROLE_TARGET: Record<Role, number> = {
  Wicketkeeper: 2,
  Batter: 6,
  'All-rounder': 5,
  Bowler: 8,
};

/** Nobody pays more than ₹28 Cr for one player */
export const PRICE_CEILING = 2800;

export interface DifficultyProfile {
  /** Spread of valuation mistakes (log-normal sd) */
  noise: number;
  /** Multiplier on stars (rating 85+): <1 means they under-rate the best players */
  starBias: number;
  /** How much squad needs change the price (0 = ignored) */
  needWeight: number;
  /** How far over the "per slot" budget they will go: >1 = careless early spending */
  paceSlack: number;
  /** Thinking time before a bid, in ms at normal speed */
  reaction: [number, number];
  /** Chance they actually bid when it's their turn and the price is right */
  eagerness: number;
  /** Chance of waiting for the final seconds before bidding */
  snipe: number;
  /** Will push the price up to this × their own value when the human team is winning */
  pushOnUser: number;
  /** Save money for stars early in the auction (non-stars valued lower until 40% in) */
  saveForStars: boolean;
  /** Discount on players who wouldn't make the XI or the top of the bench (0 = never thinks about it) */
  benchAware: number;
}

export const PROFILES: Record<Difficulty, DifficultyProfile> = {
  EASY: {
    noise: 0.28, starBias: 0.72, needWeight: 0.3, paceSlack: 2.2,
    reaction: [900, 2400], eagerness: 0.6, snipe: 0, pushOnUser: 1, saveForStars: false, benchAware: 0,
  },
  MEDIUM: {
    noise: 0.14, starBias: 0.95, needWeight: 1, paceSlack: 1.4,
    reaction: [500, 1500], eagerness: 0.85, snipe: 0.1, pushOnUser: 1, saveForStars: false, benchAware: 0.25,
  },
  HARD: {
    noise: 0.06, starBias: 1.08, needWeight: 1.25, paceSlack: 1.15,
    reaction: [300, 1000], eagerness: 1, snipe: 0.35, pushOnUser: 1.07, saveForStars: true, benchAware: 0.5,
  },
};

export interface ValuationContext {
  /** Scales raw values to the money actually in the room */
  marketFactor: number;
  /** 0 at the start of the auction, 1 at the end */
  progress: number;
  /** Players of each role still to come in the auction (including this one) */
  remainingByRole: Record<Role, number>;
}

const roleCount = (team: TeamState, role: Role) => team.squad.filter(e => e.player.role === role).length;

/** Ratings of the team's current best 11, lowest last (rough: ignores XI balance). */
function eleventhBest(team: TeamState): number {
  const ratings = team.squad.map(e => e.player.rating).sort((a, b) => b - a);
  return ratings.length >= 11 ? ratings[10] : 0;
}

function eighteenthBest(team: TeamState): number {
  const ratings = team.squad.map(e => e.player.rating).sort((a, b) => b - a);
  return ratings.length >= 18 ? ratings[17] : 0;
}

/**
 * The most this team will pay for `player`, in lakhs. 0 = not interested.
 * Computed once when the player comes up, with this team's own valuation noise.
 */
export function maxPriceFor(
  team: TeamState,
  player: SimPlayer,
  base: number,
  ctx: ValuationContext,
  profile: DifficultyProfile,
  rng: Rng,
): number {
  const squadSize = team.squad.length;
  if (squadSize >= MAX_SQUAD) return 0;
  const overseasLeft = MAX_OVERSEAS - overseasCount(team);
  if (player.overseas && overseasLeft <= 0) return 0;

  // 1. What the market says he's worth
  let value = Math.max(base, rawValue(player.rating) * ctx.marketFactor);
  if (player.rating >= 85) value *= profile.starBias;
  if (profile.saveForStars && player.rating < 80 && ctx.progress < 0.4) value *= 0.85;

  // 2. What this team needs (relative: an empty squad needs everything, so that alone isn't a premium)
  const have = roleCount(team, player.role);
  const target = Math.max(1, Math.round((ROLE_TARGET[player.role] * team.targetSize) / 21));
  let need: number;
  if (have < target) {
    // Scarce roles (few left in the auction) get pricier
    const scarcity = ctx.remainingByRole[player.role] <= (target - have) * 3 ? 0.08 : 0;
    need = 1 + 0.04 * Math.min(target - have, 3) + scarcity;
  } else {
    need = have >= target + 2 ? 0.6 : 0.85;
  }
  if (squadSize >= 11 && player.rating > eleventhBest(team)) need += 0.1; // walks into the XI
  if (squadSize >= 18 && player.rating <= eighteenthBest(team)) value *= 1 - profile.benchAware; // wouldn't count
  if (player.overseas && overseasLeft <= 2) need -= 0.15;
  value *= 1 + (need - 1) * profile.needWeight;

  // 3. Personal taste and judgement error
  value *= team.taste[player.role];
  value *= Math.exp(rng.gauss() * profile.noise);

  // 4. Money: never break the minimum-squad reserve, and don't sink too much of the purse into one player
  const slotsNeeded = Math.max(0, team.minSquad - squadSize);
  const reserve = Math.max(0, slotsNeeded - 1) * MIN_BASE;
  const spendable = team.purse - reserve;
  const plannedBuys = Math.max(1, Math.min(MAX_SQUAD - squadSize, Math.max(slotsNeeded, team.targetSize - squadSize)));
  const perSlot = team.purse / plannedBuys;
  const share = player.rating >= 88 ? 0.2 : player.rating >= 82 ? 0.13 : player.rating >= 75 ? 0.08 : 0.05;
  const paceCap = Math.max(perSlot * 1.3, team.purse * share) * profile.paceSlack;

  const max = Math.min(value, spendable, Math.max(paceCap, base), PRICE_CEILING);
  return max >= base ? Math.floor(max) : 0;
}

/** Each computer team gets slightly different tastes (e.g. one loves spin-bowling all-rounders). */
export function randomTaste(rng: Rng): Record<Role, number> {
  return {
    Batter: rng.range(0.9, 1.15),
    'All-rounder': rng.range(0.9, 1.15),
    Wicketkeeper: rng.range(0.9, 1.1),
    Bowler: rng.range(0.9, 1.15),
  };
}
