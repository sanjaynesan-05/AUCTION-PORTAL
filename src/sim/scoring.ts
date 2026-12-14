// Final squad ratings: best balanced XI + depth + value for money.
import type { SquadEntry, TeamState } from './types';
import { rawValue } from './ai';

export interface TeamScore {
  code: string;
  xi: SquadEntry[];
  xiScore: number;
  depthScore: number;
  valueScore: number;
  penalty: number;
  total: number;
  spent: number;
}

/**
 * How much a player adds on the field. Stars count for more than their raw rating:
 * a 96 is worth far more than two 80s in a T20 XI.
 */
export const impact = (rating: number) => rating + 0.06 * Math.max(0, rating - 70) ** 2;

const isBowlingOption = (e: SquadEntry) => e.player.role === 'Bowler' || e.player.role === 'All-rounder';
const isBattingOption = (e: SquadEntry) => e.player.role !== 'Bowler';

/**
 * Best XI under T20 team rules: at least 1 wicketkeeper, at most 4 overseas,
 * at least 5 bowling options and at least 5 batting options (all-rounders count as both).
 */
export function bestXI(squad: SquadEntry[]): SquadEntry[] {
  const sorted = [...squad].sort((a, b) => b.player.rating - a.player.rating);
  const keeper = sorted.find(e => e.player.role === 'Wicketkeeper' && !e.player.overseas)
    ?? sorted.find(e => e.player.role === 'Wicketkeeper');
  const xi: SquadEntry[] = keeper ? [keeper] : [];

  const count = (pred: (e: SquadEntry) => boolean) => xi.filter(pred).length;
  for (const e of sorted) {
    if (xi.length >= 11) break;
    if (xi.includes(e)) continue;
    if (e.player.overseas && count(x => x.player.overseas) >= 4) continue;

    // Only take him if the slots left after him can still cover the bowling/batting minimums.
    // All-rounders still on the bench can cover one of each.
    const after = [...xi, e];
    const slotsLeft = 11 - after.length;
    const bowlNeed = Math.max(0, 5 - after.filter(isBowlingOption).length);
    const batNeed = Math.max(0, 5 - after.filter(isBattingOption).length);
    const allRoundersLeft = sorted.filter(x => !after.includes(x) && x.player.role === 'All-rounder').length;
    const slotsRequired = bowlNeed + batNeed - Math.min(allRoundersLeft, bowlNeed, batNeed);
    if (slotsRequired > slotsLeft) continue;
    xi.push(e);
  }
  return xi.sort((a, b) => b.player.rating - a.player.rating);
}

export function scoreTeam(team: TeamState, marketFactor: number): TeamScore {
  const xi = bestXI(team.squad);
  const xiScore = Math.round(xi.reduce((s, e) => s + impact(e.player.rating), 0));

  const bench = team.squad
    .filter(e => !xi.includes(e))
    .map(e => impact(e.player.rating))
    .sort((a, b) => b - a)
    .slice(0, 7);
  const depthScore = Math.round(bench.reduce((s, r) => s + r, 0) * 0.3);

  // Value: what the bought players were worth on the market versus what was paid (0.5 pt per crore)
  const bought = team.squad.filter(e => e.price !== null);
  const worth = bought.reduce((s, e) => s + Math.max(e.price ?? 0, rawValue(e.player.rating) * marketFactor), 0);
  const spent = bought.reduce((s, e) => s + (e.price ?? 0), 0);
  const valueScore = Math.max(-15, Math.min(15, Math.round(((worth - spent) / 100) * 0.5)));

  let penalty = 0;
  if (team.squad.length < team.minSquad) penalty += (team.minSquad - team.squad.length) * 12;
  if (xi.length < 11) penalty += (11 - xi.length) * 40;
  if (!xi.some(e => e.player.role === 'Wicketkeeper')) penalty += 30;

  return {
    code: team.info.code,
    xi,
    xiScore,
    depthScore,
    valueScore,
    penalty,
    total: xiScore + depthScore + valueScore - penalty,
    spent,
  };
}
