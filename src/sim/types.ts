// Shared types for the single-player auction simulator. All money is in lakhs (100L = ₹1 Cr).

export type SimMode = 'MINI' | 'MEGA';
export type SimLength = 'QUICK' | 'FULL';
export type Difficulty = 'EASY' | 'MEDIUM' | 'HARD';
export type Speed = 'NORMAL' | 'FAST';
export type Role = 'Batter' | 'Bowler' | 'All-rounder' | 'Wicketkeeper';

export interface SetSlot {
  set: number;
  setName: string;
  base: number; // lakhs
}

export interface SimPlayer {
  id: string;
  name: string;
  role: Role;
  nationality: string;
  overseas: boolean;
  age: number | null;
  rating: number;
  /** Team code that retained him for 2027 (MINI mode puts him straight into that squad) */
  retainedBy: string | null;
  /** Local photo path (/players/...), when one was found */
  image?: string | null;
  mini: SetSlot;
  mega: SetSlot;
}

export interface SimTeamInfo {
  code: string;
  name: string;
  color: string;
  logo: string;
  /** Purse after 2027 retentions, in lakhs (MINI mode) */
  miniPurse: number;
}

export interface SimData {
  players: SimPlayer[];
  teams: SimTeamInfo[];
}

export interface GameConfig {
  mode: SimMode;
  length: SimLength;
  difficulty: Difficulty;
  userTeam: string;
  speed: Speed;
  seed: number;
}

export interface SquadEntry {
  player: SimPlayer;
  /** null = 2027 retention (no auction price) */
  price: number | null;
}

export interface TeamState {
  info: SimTeamInfo;
  isUser: boolean;
  purse: number;
  startingPurse: number;
  squad: SquadEntry[];
  /** Fewest players a squad must end with (18, or 12 in a quick mega auction) */
  minSquad: number;
  /** Squad size the computer plans for */
  targetSize: number;
  /** Per-role taste of a computer team (1 = neutral) */
  taste: Record<Role, number>;
}

export interface Lot {
  player: SimPlayer;
  base: number;
  setName: string;
  round: 1 | 2;
}

export type GameEvent =
  | { kind: 'BID'; at: number; team: string; amount: number; player: string }
  | { kind: 'SOLD'; at: number; team: string; amount: number; player: string }
  | { kind: 'UNSOLD'; at: number; player: string }
  | { kind: 'ROUND2'; at: number; count: number };

export type Phase = 'LOT' | 'BREAK' | 'DONE';

export interface LotResult {
  lot: Lot;
  team: string | null;
  price: number | null;
}

/** The set of players on the block, for the "this set" list */
export interface SetInfo {
  number: number;
  name: string;
  round: 1 | 2;
  /** Every lot of the set in auction order */
  lots: Lot[];
  /** How many of them already have a result */
  done: number;
}

/** What happened to a whole set when the user skipped it */
export interface SetSummary {
  number: number;
  name: string;
  round: 1 | 2;
  sold: LotResult[];
  unsold: Lot[];
  total: number;
}
