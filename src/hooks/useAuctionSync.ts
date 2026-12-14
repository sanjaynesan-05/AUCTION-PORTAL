import { useEffect } from 'react';
import { useAuctionStore, Player, mapTeam, getNextBidIncrement, AuctionMode } from '../store/useAuctionStore';
import { socketUrl, fetchFromBackend, toRupees, toLakhs } from '../utils/api';

export interface ActionResult {
  success: boolean;
  message: string;
}

/* ------------------------------------------------------------------ */
/* One WebSocket shared by every component that uses the hook.         */
/* It reconnects with backoff (the backend restarts on code changes)   */
/* and reloads all data after each reconnect so nothing is missed.     */
/* ------------------------------------------------------------------ */
let socket: WebSocket | null = null;
let subscribers = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
let retryDelay = 1000;

function handleMessage(event: MessageEvent) {
  const store = useAuctionStore.getState();
  let msg: { type: string; data: any }; // eslint-disable-line @typescript-eslint/no-explicit-any
  try {
    msg = JSON.parse(event.data);
  } catch {
    return;
  }

  switch (msg.type) {
    case 'BID_UPDATE':
      store.applyBidUpdate(toLakhs(msg.data.amount), msg.data.team_id ?? null);
      break;
    case 'PLAYER_SOLD':
      store.applySold(msg.data.player_id, msg.data.team_id, toLakhs(msg.data.sold_price));
      break;
    case 'PLAYER_UNSOLD':
      store.applyUnsold(msg.data.player_id);
      void store.fetchInitialData();
      break;
    case 'LEADERBOARD_UPDATE':
      store.setTeams(msg.data.map(mapTeam));
      break;
    case 'PLAYER_SELECTED':
    case 'PLAYERS_UPDATED':
    case 'AUCTION_RESET':
    case 'AUCTION_COMPLETED':
    case 'STATE_SYNC':
      void store.fetchInitialData();
      break;
  }
}

function connect() {
  if (socket || subscribers === 0) return;
  const ws = new WebSocket(socketUrl);
  socket = ws;

  ws.onopen = () => {
    retryDelay = 1000;
    useAuctionStore.getState().setConnected(true);
    void useAuctionStore.getState().fetchInitialData();
  };
  ws.onmessage = handleMessage;
  ws.onclose = () => {
    if (socket === ws) socket = null;
    useAuctionStore.getState().setConnected(false);
    if (subscribers > 0 && !retryTimer) {
      retryTimer = setTimeout(() => {
        retryTimer = null;
        connect();
      }, retryDelay);
      retryDelay = Math.min(retryDelay * 2, 10000);
    }
  };
  ws.onerror = () => ws.close();
}

function subscribe() {
  subscribers += 1;
  connect();
  return () => {
    subscribers -= 1;
    if (subscribers === 0) {
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = null;
      const ws = socket;
      socket = null;
      ws?.close();
    }
  };
}

async function run(action: () => Promise<unknown>, success: string): Promise<ActionResult> {
  try {
    await action();
    return { success: true, message: success };
  } catch (e) {
    const message = e instanceof Error ? e.message : 'Request failed';
    console.error(message);
    return { success: false, message };
  }
}

const post = (path: string, body?: unknown) =>
  fetchFromBackend(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) });

export interface PlayerInput {
  name: string;
  role: string;
  nationality: string;
  age: number | null;
  image: string;
  basePrice: number; // lakhs
  setNumber: number;
  setName: string;
  points: number;
}

const toPlayerPayload = (p: Partial<PlayerInput>) => {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const body: Record<string, any> = {};
  if (p.name !== undefined) body.name = p.name;
  if (p.role !== undefined) body.role = p.role;
  if (p.nationality !== undefined) body.nationality = p.nationality;
  if (p.age !== undefined) body.age = p.age;
  if (p.image !== undefined) body.image = p.image || null;
  if (p.basePrice !== undefined) body.base_price = toRupees(p.basePrice);
  if (p.setNumber !== undefined) body.set_number = p.setNumber;
  if (p.setName !== undefined) body.set_name = p.setName;
  if (p.points !== undefined) body.points = p.points;
  return body;
};

/** Auction state plus actions that go through the backend. All amounts are in lakhs. */
export const useAuctionSync = () => {
  const state = useAuctionStore();

  useEffect(() => {
    const unsubscribe = subscribe();
    void useAuctionStore.getState().fetchInitialData();
    return unsubscribe;
  }, []);

  return {
    ...state,
    getNextBidIncrement,

    /** Put a player up for auction (or bring back an unsold one). */
    setCurrentPlayer: (player: Player | null) =>
      player
        ? run(() => post(`/auction/select-player/${player.id}`), `${player.name} is up`)
        : Promise.resolve({ success: true, message: '' }),

    /** Auctioneer sets the displayed price (no team attached). */
    updateBidDisplay: (amount: number) =>
      run(() => post('/auction/bid', { amount: toRupees(amount) }), 'Price updated'),

    /** A team bid; validated by the backend (increment, purse, squad size). */
    placeBid: (teamId: string, amount: number) =>
      run(() => post('/auction/bid', { team_id: teamId, amount: toRupees(amount) }), 'Bid placed'),

    /** Sell the current player to `teamId` for `price`. The store updates from the PLAYER_SOLD event. */
    markSold: (playerId: string, teamId: string, price: number) =>
      run(
        () => post('/auction/confirm-sale', { player_id: playerId, team_id: teamId, amount: toRupees(price) }),
        'Player sold'
      ),

    markUnsold: (playerId: string) =>
      run(() => post('/auction/mark-unsold', { player_id: playerId }), 'Player unsold'),

    /** Start over. Pass a mode to switch between the 2027 mini auction and a fresh mega auction. */
    resetAuction: (mode?: AuctionMode) =>
      run(() => post('/auction/reset', mode ? { mode } : undefined), mode === 'MEGA' ? 'Mega auction ready' : 'Auction reset'),

    addPlayer: (player: PlayerInput) =>
      run(() => post('/players/', toPlayerPayload(player)), `${player.name} added`),

    updatePlayer: (playerId: string, changes: Partial<PlayerInput>) =>
      run(
        () => fetchFromBackend(`/players/${playerId}`, { method: 'PUT', body: JSON.stringify(toPlayerPayload(changes)) }),
        'Player updated'
      ),

    removePlayer: (playerId: string) =>
      run(() => fetchFromBackend(`/players/${playerId}`, { method: 'DELETE' }), 'Player removed'),
  };
};
