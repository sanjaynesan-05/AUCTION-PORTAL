import { useEffect } from 'react';
import { useAuctionStore, Player } from '../store/useAuctionStore';
import { socketUrl, fetchFromBackend, toRupees, toLakhs } from '../utils/api';

export const useAuctionSync = () => {
  const store = useAuctionStore();

  useEffect(() => {
    // 1. Fetch Initial Data
    store.fetchInitialData();

    // 2. Setup WebSocket
    const ws = new WebSocket(socketUrl);

    ws.onmessage = (event) => {
      const msg = JSON.parse(event.data);
      console.log('WS Message:', msg);

      switch (msg.type) {
        case 'BID_UPDATE':
          // Convert from backend (₹) to frontend (Lakhs)
          store.updateBidDisplay(toLakhs(msg.data.amount), msg.data.team_id);
          break;

        case 'PLAYER_SOLD':
          store.markSold(msg.data.player_id, msg.data.team_id, toLakhs(msg.data.sold_price));
          break;

        case 'AUCTION_RESET':
          store.fetchInitialData(); // Full reload
          break;

        case 'PLAYER_SELECTED':
          store.fetchInitialData(); // Sync current player and state
          break;

        case 'LEADERBOARD_UPDATE':
          store.setTeams(msg.data.map((t: any) => ({
            id: t.id,
            name: t.name,
            shortName: t.code,
            purse: toLakhs(t.purse_balance),
            logo: t.logo_url,
            players: [],
            color: t.color || '#000',
            primaryColor: t.primary_color || '#000',
            secondaryColor: t.secondary_color || '#fff',
            rank: t.rank,
            totalPoints: t.total_points
          })));
          break;

        case 'AUCTION_COMPLETED':
          store.updateState({ auctionStarted: true, auctionPaused: false });
          store.fetchInitialData();
          break;

        case 'STATE_SYNC':
          store.fetchInitialData();
          break;
      }
    };

    return () => ws.close();
  }, []);

  // Override store actions to call Backend API
  const backendActions = {
    ...store,

    startAuction: async () => {
      // Find an unsold player to start with
      const nextPlayer = store.players.find(p => !p.sold);
      if (nextPlayer) {
        await fetchFromBackend(`/auction/select-player/${nextPlayer.id}`, {
          method: 'POST'
        });
        // Status update would come via WS or manual next call
      }
    },

    placeBid: async (teamId: string, amount: number) => {
      try {
        await fetchFromBackend('/auction/bid', {
          method: 'POST',
          body: JSON.stringify({
            team_id: teamId,
            amount: toRupees(amount)
          })
        });
      } catch (e) {
        console.error('Bid failed:', e);
      }
    },

    setCurrentPlayer: async (player: Player | null) => {
      if (player) {
        try {
          await fetchFromBackend(`/auction/select-player/${player.id}`, {
            method: 'POST'
          });
        } catch (e) {
          console.error('Player selection failed:', e);
        }
      } else {
        store.setCurrentPlayer(null);
      }
    },

    updateBidDisplay: async (amount: number, _teamId: string = '') => {
      try {
        await fetchFromBackend('/auction/bid', {
          method: 'POST',
          body: JSON.stringify({
            amount: toRupees(amount)
            // team_id is omitted for price-only updates
          })
        });
      } catch (e) {
        console.error('Bid display sync failed:', e);
      }
    },

    placeBidFromViewer: async (bidAmount: number, teamId: string) => {
      try {
        await fetchFromBackend('/auction/bid', {
          method: 'POST',
          body: JSON.stringify({
            team_id: teamId,
            amount: toRupees(bidAmount)
          })
        });
        return { success: true, message: 'Bid placed successfully' };
      } catch (e: any) {
        return { success: false, message: e.message || 'Bid failed' };
      }
    },

    // Sells the player currently up for auction to the chosen team at `price` (lakhs).
    // The store is updated from the PLAYER_SOLD WebSocket event, not optimistically.
    markSold: async (playerId: string, teamId: string, price: number) => {
      try {
        await fetchFromBackend('/auction/confirm-sale', {
          method: 'POST',
          body: JSON.stringify({
            player_id: playerId,
            team_id: teamId,
            amount: toRupees(price)
          })
        });
        return { success: true, message: 'Player sold' };
      } catch (e: any) {
        console.error('Sale confirmation failed:', e);
        return { success: false, message: e?.message || 'Sale failed' };
      }
    },

    resetAuction: async () => {
      try {
        await fetchFromBackend('/auction/reset', { method: 'POST' });
        await store.fetchInitialData();
      } catch (e) {
        console.error('Reset failed:', e);
      }
    }

  };

  return backendActions;
};