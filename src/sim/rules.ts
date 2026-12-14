// Auction rules shared by the simulator engine, the computer teams and the screens.
import type { Role, SimPlayer, TeamState } from './types';

export const MAX_SQUAD = 25;
export const MIN_SQUAD = 18;
export const MAX_OVERSEAS = 8;
/** Cheapest base price: what a team must keep per slot it still has to fill */
export const MIN_BASE = 30;
export const MEGA_PURSE = 13000; // ₹130 Cr

export const ROLES: Role[] = ['Batter', 'All-rounder', 'Wicketkeeper', 'Bowler'];

/** IPL increments, in lakhs: +5L to ₹1 Cr, +10L to ₹2 Cr, +20L to ₹5 Cr, then +25L. */
export function increment(current: number): number {
  if (current < 100) return 5;
  if (current < 200) return 10;
  if (current < 500) return 20;
  return 25;
}

export function nextBid(base: number, current: number, hasLeader: boolean): number {
  return hasLeader ? current + increment(current) : Math.max(base, current);
}

export const overseasCount = (team: TeamState) => team.squad.filter(e => e.player.overseas).length;

/** Money a team must keep back after spending `amount`, to still reach the minimum squad. */
export function reserveAfter(team: TeamState): number {
  const slotsStillNeeded = Math.max(0, team.minSquad - (team.squad.length + 1));
  return slotsStillNeeded * MIN_BASE;
}

/** Why `team` can't bid `amount` for `player`, or null if it can. */
export function bidBlocker(team: TeamState, player: SimPlayer, amount: number): string | null {
  if (team.squad.length >= MAX_SQUAD) return `Squad full (${MAX_SQUAD})`;
  if (player.overseas && overseasCount(team) >= MAX_OVERSEAS) return `Overseas limit (${MAX_OVERSEAS})`;
  if (amount > team.purse) return 'Not enough purse';
  if (team.purse - amount < reserveAfter(team)) {
    return `Keep ₹${reserveAfter(team)}L to reach ${team.minSquad} players`;
  }
  return null;
}

export function formatLakhs(lakhs: number): string {
  if (lakhs >= 100) {
    const cr = lakhs / 100;
    return `₹${Number.isInteger(cr) ? cr : cr.toFixed(2).replace(/0$/, '')} Cr`;
  }
  return `₹${lakhs}L`;
}

/** Small seeded PRNG (mulberry32) so a game can be replayed and tuned. */
export function makeRng(seed: number) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (lo: number, hi: number) => lo + (hi - lo) * next(),
    /** Standard normal sample (Box-Muller) */
    gauss: () => Math.sqrt(-2 * Math.log(1 - next())) * Math.cos(2 * Math.PI * next()),
    shuffle<T>(items: T[]): T[] {
      const out = [...items];
      for (let i = out.length - 1; i > 0; i--) {
        const j = Math.floor(next() * (i + 1));
        [out[i], out[j]] = [out[j], out[i]];
      }
      return out;
    },
  };
}
export type Rng = ReturnType<typeof makeRng>;
