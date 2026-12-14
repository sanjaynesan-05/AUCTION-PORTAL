import { create } from 'zustand';
import { fetchFromBackend, toLakhs } from '../utils/api';

// All money in the store is in LAKHS (the backend uses rupees; see utils/api.ts).

export interface Player {
  id: string;
  name: string;
  role: string;
  nationality: string;
  age: number | null;
  image: string;
  sold: boolean;
  unsold: boolean;
  /** In a squad as a 2027 retention (MINI mode): already there, no price */
  retained: boolean;
  /** Retained by a team in real life (true in both modes) */
  realRetention: boolean;
  teamId?: string;
  setNumber: number;
  setName: string;
  basePrice: number;
  points: number;
  price?: number;
}

export interface Team {
  id: string;
  name: string;
  shortName: string;
  purse: number;
  /** Purse the team entered the auction with (after retentions), in lakhs */
  startingPurse: number;
  logo: string;
  players: string[];
  color: string;
  primaryColor: string;
  secondaryColor: string;
  rank?: number;
  totalPoints?: number;
  playersCount?: number;
}

export interface BidHistoryItem {
  teamId: string;
  amount: number;
  timestamp: number;
}

/** Outcome of the last player to go under the hammer; drives the SOLD / UNSOLD banner. */
export interface AuctionResult {
  type: 'SOLD' | 'UNSOLD';
  playerId: string;
  teamId?: string;
  price?: number;
  at: number;
}

/** Starting purse per team in lakhs (₹130 Cr). Mirrors DEFAULT_PURSE in backend/app/core/constants.py. */
export const STARTING_PURSE_LAKHS = 13000;

/** Max players per squad. Mirrors MAX_SQUAD_SIZE in backend/app/core/constants.py. */
export const MAX_SQUAD_SIZE = 25;

export type AuctionStatus = 'WAITING' | 'ACTIVE' | 'PAUSED' | 'COMPLETED';

/** MINI: real 2027 retained squads and purses. MEGA: fresh auction, everyone in the pool. */
export type AuctionMode = 'MINI' | 'MEGA';

export const MAX_OVERSEAS = 8;
export const isOverseas = (p: { nationality: string }) => (p.nationality || 'India').trim().toLowerCase() !== 'india';

/** IPL bid increments, in lakhs: +5L up to 1 Cr, +10L to 2 Cr, +20L to 5 Cr, +25L beyond. */
export function getNextBidIncrement(currentBid: number): number {
  if (currentBid < 100) return 5;
  if (currentBid < 200) return 10;
  if (currentBid < 500) return 20;
  return 25;
}

export const isAvailable = (p: Player) => !p.sold && !p.unsold;

/* eslint-disable @typescript-eslint/no-explicit-any -- raw API payloads */
export const mapPlayer = (p: any): Player => ({
  id: p.id,
  name: p.name,
  role: p.role,
  nationality: p.nationality,
  age: p.age ?? null,
  image: p.image || '',
  sold: Boolean(p.is_sold),
  unsold: Boolean(p.is_unsold),
  retained: Boolean(p.is_retained && p.is_sold && p.sold_price == null),
  realRetention: Boolean(p.is_retained),
  teamId: p.team_id ?? undefined,
  setNumber: p.set_number,
  setName: p.set_name,
  basePrice: toLakhs(p.base_price ?? 0),
  points: p.points ?? 0,
  price: p.sold_price ? toLakhs(p.sold_price) : undefined,
});

export const mapTeam = (t: any): Team => ({
  id: t.id,
  name: t.name,
  shortName: t.code,
  purse: toLakhs(t.purse_balance),
  startingPurse: t.starting_purse != null ? toLakhs(t.starting_purse) : STARTING_PURSE_LAKHS,
  logo: t.logo_url || '',
  players: [],
  color: t.color || '#000',
  primaryColor: t.primary_color || '#000',
  secondaryColor: t.secondary_color || '#fff',
  rank: t.rank,
  totalPoints: t.total_points,
  playersCount: t.players_count,
});
/* eslint-enable @typescript-eslint/no-explicit-any */

interface AuctionStore {
  players: Player[];
  teams: Team[];
  status: AuctionStatus;
  mode: AuctionMode;
  currentPlayer: Player | null;
  /** True once the auction has begun: a player is up, or anyone has been sold/unsold. */
  auctionStarted: boolean;
  auctionPaused: boolean;
  currentBid: number;
  currentBidder: string | null;
  bidHistory: BidHistoryItem[];
  currentSetName: string | null;
  lastResult: AuctionResult | null;
  connected: boolean;
  loaded: boolean;
  loadError: string | null;

  fetchInitialData: () => Promise<void>;
  applyBidUpdate: (amount: number, teamId: string | null) => void;
  applySold: (playerId: string, teamId: string, price: number) => void;
  applyUnsold: (playerId: string) => void;
  setTeams: (teams: Team[]) => void;
  setConnected: (connected: boolean) => void;
  clearLastResult: () => void;
}

const startedFrom = (status: AuctionStatus, players: Player[]) =>
  status !== 'WAITING' || players.some(p => p.sold || p.unsold);

export const useAuctionStore = create<AuctionStore>((set, get) => ({
  players: [],
  teams: [],
  status: 'WAITING',
  mode: 'MINI',
  currentPlayer: null,
  auctionStarted: false,
  auctionPaused: false,
  currentBid: 0,
  currentBidder: null,
  bidHistory: [],
  currentSetName: null,
  lastResult: null,
  connected: false,
  loaded: false,
  loadError: null,

  fetchInitialData: async () => {
    try {
      const [playersData, teamsData, stateData] = await Promise.all([
        fetchFromBackend('/players/'),
        fetchFromBackend('/teams/leaderboard'),
        fetchFromBackend('/auction/state'),
      ]);
      const players: Player[] = playersData.map(mapPlayer);
      const status = stateData.status as AuctionStatus;
      const currentPlayer = players.find(p => p.id === stateData.current_player_id) || null;
      const currentBid = toLakhs(stateData.current_bid);
      const bidderChanged = stateData.current_bidder_id !== get().currentBidder;

      set({
        players,
        teams: teamsData.map(mapTeam),
        status,
        mode: (stateData.mode as AuctionMode) || 'MINI',
        auctionStarted: startedFrom(status, players),
        auctionPaused: status === 'PAUSED',
        currentPlayer,
        currentBid,
        currentBidder: stateData.current_bidder_id,
        currentSetName: currentPlayer?.setName || null,
        bidHistory: currentPlayer && currentPlayer.id === get().currentPlayer?.id && !bidderChanged
          ? get().bidHistory
          : [],
        loaded: true,
        loadError: null,
      });
    } catch (error) {
      console.error('Failed to fetch initial data:', error);
      set({ loadError: error instanceof Error ? error.message : 'Could not reach the backend' });
    }
  },

  applyBidUpdate: (amount, teamId) => {
    const state = get();
    set({
      currentBid: amount,
      currentBidder: teamId ?? state.currentBidder,
      bidHistory: [...state.bidHistory, { teamId: teamId || '', amount, timestamp: Date.now() }],
    });
  },

  applySold: (playerId, teamId, price) => {
    set(state => {
      const players = state.players.map(p =>
        p.id === playerId ? { ...p, sold: true, unsold: false, teamId, price } : p
      );
      return {
        players,
        currentPlayer: null,
        currentBid: 0,
        currentBidder: null,
        bidHistory: [],
        auctionStarted: true,
        lastResult: { type: 'SOLD', playerId, teamId, price, at: Date.now() },
      };
    });
  },

  applyUnsold: (playerId) => {
    set(state => ({
      players: state.players.map(p => (p.id === playerId ? { ...p, unsold: true } : p)),
      currentPlayer: null,
      currentBid: 0,
      currentBidder: null,
      bidHistory: [],
      auctionStarted: true,
      lastResult: { type: 'UNSOLD', playerId, at: Date.now() },
    }));
  },

  setTeams: (teams) => set({ teams }),
  setConnected: (connected) => set({ connected }),
  clearLastResult: () => set({ lastResult: null }),
}));
