import type { useAuctionSync } from '../../hooks/useAuctionSync';

/** Everything the admin tabs need from the live auction: state plus backend actions. */
export type AuctionSync = ReturnType<typeof useAuctionSync>;

export interface TabProps {
  sync: AuctionSync;
  /** Show (or clear, with null) an error banner at the top of the admin screen */
  onError: (message: string | null) => void;
}

export const ROLES = ['Batter', 'Bowler', 'All-rounder', 'Wicketkeeper'] as const;
