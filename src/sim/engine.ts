// The single-player auction: an automatic auctioneer, nine computer teams and you.
// Time only moves when tick(dt) is called, so the same engine runs the live game
// (ticked by the screen) and fast headless test runs.
import type {
  Difficulty, GameConfig, GameEvent, Lot, LotResult, Phase, Role, SimData, SimPlayer, TeamState,
} from './types';
import { bidBlocker, makeRng, MAX_SQUAD, MEGA_PURSE, MIN_SQUAD, nextBid, ROLES, type Rng } from './rules';
import { maxPriceFor, PRICE_CEILING, PROFILES, randomTaste, rawValue, type DifficultyProfile } from './ai';
import { scoreTeam, type TeamScore } from './scoring';

/** Quick games auction only the best players; a quick mega auction needs smaller squads */
const QUICK_LOTS = { MINI: 60, MEGA: 150 } as const;
const QUICK_MEGA_MIN_SQUAD = 12;

const TIMING = {
  NORMAL: { open: 8000, afterBid: 6000, break: 2000, reaction: 1 },
  FAST: { open: 4500, afterBid: 3500, break: 1000, reaction: 0.55 },
};

interface Current {
  lot: Lot;
  bid: number;
  leader: string | null;
  clock: number;
  openedAt: number;
  /** Most each computer team will pay for this player */
  maxPrice: Map<string, number>;
  /** When each computer team next considers bidding (Infinity = dropped out) */
  nextAt: Map<string, number>;
  userPassed: boolean;
}

export interface EngineOptions {
  /** Let a computer brain play the user's team too (used for automatic tuning runs) */
  userAutopilot?: Difficulty;
}

export class AuctionGame {
  readonly config: GameConfig;
  readonly teams: TeamState[];
  readonly lots: Lot[];
  readonly results: LotResult[] = [];
  readonly events: GameEvent[] = [];
  readonly marketFactor: number;

  now = 0;
  phase: Phase = 'BREAK';
  lotIndex = -1;
  round: 1 | 2 = 1;
  current: Current | null = null;
  lastResult: LotResult | null = null;
  /** Total events ever pushed (the list itself keeps only the last 200), for sounds and effects */
  eventCount = 0;
  /** Bumped on every visible change, so the screen knows when to re-render */
  version = 0;

  private rng: Rng;
  private profile: DifficultyProfile;
  private userProfile: DifficultyProfile | null;
  private breakUntil = 800;
  private unsold: Lot[] = [];
  private userBidOnLot = false;
  private timing: (typeof TIMING)['NORMAL'];

  constructor(data: SimData, config: GameConfig, options: EngineOptions = {}) {
    this.config = config;
    this.rng = makeRng(config.seed);
    this.profile = PROFILES[config.difficulty];
    this.userProfile = options.userAutopilot ? PROFILES[options.userAutopilot] : null;
    this.timing = TIMING[config.speed];

    // Teams: real 2027 squads and purses in MINI mode, empty squads and ₹130 Cr in MEGA
    const quickMega = config.mode === 'MEGA' && config.length === 'QUICK';
    const minSquad = quickMega ? QUICK_MEGA_MIN_SQUAD : MIN_SQUAD;
    this.teams = data.teams.map(info => {
      const squad = config.mode === 'MINI'
        ? data.players.filter(p => p.retainedBy === info.code).map(player => ({ player, price: null }))
        : [];
      const purse = config.mode === 'MINI' ? info.miniPurse : MEGA_PURSE;
      return {
        info,
        isUser: info.code === config.userTeam,
        purse,
        startingPurse: purse,
        squad,
        minSquad,
        targetSize: quickMega ? 15 : 21,
        taste: randomTaste(this.rng),
      };
    });

    // Lots: everyone not already in a squad, in set order, shuffled within each set
    const layout = config.mode === 'MINI' ? 'mini' : 'mega';
    let pool = data.players.filter(p => config.mode === 'MEGA' || !p.retainedBy);
    if (config.length === 'QUICK') {
      pool = [...pool].sort((a, b) => b.rating - a.rating).slice(0, QUICK_LOTS[config.mode]);
    }
    const bySet = new Map<number, SimPlayer[]>();
    for (const p of pool) {
      const set = p[layout].set;
      bySet.set(set, [...(bySet.get(set) ?? []), p]);
    }
    this.lots = [...bySet.keys()].sort((a, b) => a - b).flatMap(set =>
      this.rng.shuffle(bySet.get(set)!).map(player => ({
        player,
        base: player[layout].base,
        setName: player[layout].setName,
        round: 1 as const,
      }))
    );

    // Scale player values to the money actually in the room
    const money = this.teams.reduce((s, t) => s + t.purse, 0);
    const slots = this.teams.reduce((s, t) => s + Math.max(0, t.targetSize + 1 - t.squad.length), 0);
    const demand = this.lots
      .map(l => rawValue(l.player.rating))
      .sort((a, b) => b - a)
      .slice(0, slots)
      .reduce((s, v) => s + v, 0);
    this.marketFactor = demand > 0 ? Math.min(4, Math.max(0.15, (money * 0.8) / demand)) : 1;
  }

  // ---------- what the screen reads ----------

  get user(): TeamState {
    return this.teams.find(t => t.isUser)!;
  }

  team(code: string): TeamState {
    return this.teams.find(t => t.info.code === code)!;
  }

  /** The amount a new bid on the current player would be */
  get nextAmount(): number {
    const c = this.current;
    return c ? nextBid(c.lot.base, c.bid, c.leader !== null) : 0;
  }

  /** Why the user can't bid right now, or null */
  get userBlocker(): string | null {
    const c = this.current;
    if (this.phase !== 'LOT' || !c) return 'Waiting for the next player';
    if (c.leader === this.config.userTeam) return 'You hold the highest bid';
    return bidBlocker(this.user, c.lot.player, this.nextAmount);
  }

  /** "Going once" / "Going twice" calls as the clock runs down */
  get callout(): string | null {
    const c = this.current;
    if (!c || this.phase !== 'LOT') return null;
    if (c.clock <= this.timing.afterBid * 0.2) return 'Going twice…';
    if (c.clock <= this.timing.afterBid * 0.45) return 'Going once…';
    return null;
  }

  get clockFraction(): number {
    const c = this.current;
    if (!c) return 0;
    const full = c.leader ? this.timing.afterBid : this.timing.open;
    return Math.max(0, Math.min(1, c.clock / full));
  }

  get lotsLeft(): number {
    return Math.max(0, this.lots.length - this.lotIndex - (this.phase === 'LOT' ? 0 : 1));
  }

  scores(): TeamScore[] {
    return this.teams
      .map(t => scoreTeam(t, this.marketFactor))
      .sort((a, b) => b.total - a.total);
  }

  // ---------- what the user does ----------

  userBid(): string | null {
    const blocker = this.userBlocker;
    if (blocker) return blocker;
    this.placeBid(this.config.userTeam, this.nextAmount);
    return null;
  }

  /** Not interested in this player: the room moves on quickly */
  userPass() {
    if (this.current && this.current.leader !== this.config.userTeam) {
      this.current.userPassed = true;
      for (const [code, at] of this.current.nextAt) {
        if (Number.isFinite(at)) this.current.nextAt.set(code, Math.min(at, this.now + 150));
      }
      this.version++;
    }
  }

  // ---------- time ----------

  tick(dt: number) {
    if (this.phase === 'DONE') return;
    this.now += dt;

    if (this.phase === 'BREAK') {
      if (this.now >= this.breakUntil) this.openNextLot();
      return;
    }

    const c = this.current!;
    const passing = c.userPassed && c.leader !== this.config.userTeam;
    c.clock -= dt * (passing ? 4 : 1);
    this.runComputerTeams();
    if (c.clock <= 0) this.closeLot();
    this.version++;
  }

  /** Play the whole game instantly (tests and tuning) */
  runToEnd(step = 100, maxMs = 6 * 3600_000) {
    while (this.phase !== 'DONE' && this.now < maxMs) this.tick(step);
  }

  // ---------- internals ----------

  private openNextLot() {
    this.lotIndex++;
    if (this.lotIndex >= this.lots.length && this.round === 1 && this.unsold.length) {
      // Accelerated round: unsold players come back once
      this.round = 2;
      this.lots.push(...this.unsold.map(l => ({ ...l, round: 2 as const })));
      this.pushEvent({ kind: 'ROUND2', at: this.now, count: this.unsold.length });
      this.unsold = [];
    }
    if (this.lotIndex >= this.lots.length || this.teams.every(t => t.squad.length >= MAX_SQUAD)) {
      this.phase = 'DONE';
      this.current = null;
      this.version++;
      return;
    }

    const lot = this.lots[this.lotIndex];
    const progress = this.lotIndex / this.lots.length;
    const remainingByRole = Object.fromEntries(ROLES.map(r => [r, 0])) as Record<Role, number>;
    for (const l of this.lots.slice(this.lotIndex)) remainingByRole[l.player.role]++;
    const ctx = { marketFactor: this.marketFactor, progress, remainingByRole };

    const maxPrice = new Map<string, number>();
    const nextAt = new Map<string, number>();
    for (const t of this.brains()) {
      const profile = this.profileFor(t);
      maxPrice.set(t.info.code, maxPriceFor(t, lot.player, lot.base, ctx, profile, this.rng));
      nextAt.set(t.info.code, this.now + this.reactionTime(profile));
    }
    this.userBidOnLot = false;
    this.current = {
      lot, bid: 0, leader: null, clock: this.timing.open, openedAt: this.now,
      maxPrice, nextAt, userPassed: false,
    };
    this.lastResult = null;
    this.phase = 'LOT';
    this.version++;
  }

  /** Teams the computer plays (all but the user, plus the user on autopilot) */
  private brains(): TeamState[] {
    return this.teams.filter(t => !t.isUser || this.userProfile);
  }

  private profileFor(team: TeamState): DifficultyProfile {
    return team.isUser && this.userProfile ? this.userProfile : this.profile;
  }

  private reactionTime(profile: DifficultyProfile): number {
    const [lo, hi] = profile.reaction;
    // Wars between computer teams move ~3x faster until the user joins in
    const userIn = this.current?.leader === this.config.userTeam || this.userBidOnLot;
    return this.rng.range(lo, hi) * this.timing.reaction * (userIn ? 1 : 0.35);
  }

  private runComputerTeams() {
    const c = this.current!;
    const userCode = this.config.userTeam;
    for (const t of this.rng.shuffle(this.brains())) {
      const code = t.info.code;
      const at = c.nextAt.get(code)!;
      if (this.now < at || c.leader === code) continue;

      const profile = this.profileFor(t);
      const amount = this.nextAmount;
      const max = c.maxPrice.get(code) ?? 0;
      // Hard teams make the human pay: they keep pushing a little past their own value
      const limit = c.leader === userCode && !t.isUser && max > 0 ? Math.min(max * profile.pushOnUser, PRICE_CEILING, t.purse) : max;
      if (amount > limit || bidBlocker(t, c.lot.player, amount)) {
        c.nextAt.set(code, Infinity); // out for this player
        continue;
      }
      if (this.rng.next() > profile.eagerness) {
        c.nextAt.set(code, this.now + this.reactionTime(profile));
        continue;
      }
      this.placeBid(code, amount);
      return; // one bid per moment; everyone else reacts to it
    }
  }

  private placeBid(code: string, amount: number) {
    const c = this.current!;
    if (code === this.config.userTeam) this.userBidOnLot = true;
    c.bid = amount;
    c.leader = code;
    c.clock = this.timing.afterBid;
    this.pushEvent({ kind: 'BID', at: this.now, team: code, amount, player: c.lot.player.name });

    // Everyone still interested thinks again; some wait for the last seconds
    for (const t of this.brains()) {
      const tc = t.info.code;
      if (tc === code || !Number.isFinite(c.nextAt.get(tc)!)) continue;
      const profile = this.profileFor(t);
      let at = this.now + this.reactionTime(profile);
      if (profile.snipe > 0 && this.rng.next() < profile.snipe) {
        at = this.now + Math.max(300, c.clock - this.rng.range(700, 1800));
      }
      if (c.userPassed) at = Math.min(at, this.now + 200);
      c.nextAt.set(tc, at);
    }
    this.version++;
  }

  private closeLot() {
    const c = this.current!;
    let result: LotResult;
    if (c.leader) {
      const team = this.team(c.leader);
      team.purse -= c.bid;
      team.squad.push({ player: c.lot.player, price: c.bid });
      result = { lot: c.lot, team: c.leader, price: c.bid };
      this.pushEvent({ kind: 'SOLD', at: this.now, team: c.leader, amount: c.bid, player: c.lot.player.name });
    } else {
      result = { lot: c.lot, team: null, price: null };
      if (c.lot.round === 1) this.unsold.push(c.lot);
      this.pushEvent({ kind: 'UNSOLD', at: this.now, player: c.lot.player.name });
    }
    this.results.push(result);
    this.lastResult = result;
    this.phase = 'BREAK';
    // Let the celebration play out when the user buys a player
    const userWon = result.team === this.config.userTeam;
    this.breakUntil = this.now + this.timing.break * (userWon ? 2 : 1);
    this.version++;
  }

  private pushEvent(e: GameEvent) {
    this.eventCount++;
    this.events.push(e);
    if (this.events.length > 200) this.events.shift();
  }
}
