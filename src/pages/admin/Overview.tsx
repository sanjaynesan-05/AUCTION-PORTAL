import { ArrowRight } from 'lucide-react';
import { isAvailable } from '../../store/useAuctionStore';
import { teamStyle } from '../../lib/teamColor';
import { BidTicker, Button, EmptyState, LiveDot, Meter, Money, PlayerPortrait, StatTile, Surface, TeamCrest } from '../../components/ui';
import type { TabProps } from './shared';

export default function Overview({ sync, onOpenDesk }: TabProps & { onOpenDesk: () => void }) {
  const { players: allPlayers, teams, currentPlayer, currentBid, currentBidder } = sync;
  const players = allPlayers.filter((p) => !p.retained);
  const sold = players.filter((p) => p.sold);
  const unsold = players.filter((p) => p.unsold && !p.sold);
  const remaining = players.filter(isAvailable);
  const spent = sold.reduce((sum, p) => sum + (p.price || 0), 0);
  const leader = teams.find((t) => t.id === currentBidder);

  const spend = teams
    .map((t) => ({ team: t, spent: sold.filter((p) => p.teamId === t.id).reduce((s, p) => s + (p.price || 0), 0), count: sold.filter((p) => p.teamId === t.id).length }))
    .sort((a, b) => b.spent - a.spent);
  const maxSpend = Math.max(1, ...spend.map((s) => s.spent));
  // Newest sales last in the list from the store, so reverse for "recent"
  const recent = sold.slice(-6).reverse();

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Sold" value={sold.length} sub={`of ${players.length} in the pool`} progress={players.length ? sold.length / players.length : 0} accent="gold" />
        <StatTile label="Still to go" value={remaining.length} sub={unsold.length ? `${unsold.length} unsold can return` : 'None unsold'} />
        <StatTile label="Spent" value={<Money lakhs={spent} />} sub={sold.length ? <>Average <Money lakhs={Math.round(spent / sold.length)} /></> : 'No sales yet'} />
        <StatTile
          label="Top buy"
          value={sold.length ? <Money lakhs={Math.max(...sold.map((p) => p.price || 0))} /> : '—'}
          sub={sold.length ? [...sold].sort((a, b) => (b.price || 0) - (a.price || 0))[0].name : 'Waiting for the first hammer'}
        />
      </div>

      {/* Now on stage */}
      <Surface padded={false} className="overflow-hidden">
        {currentPlayer ? (
          <div className="flex flex-wrap items-center gap-5 p-5" style={teamStyle(leader?.primaryColor || leader?.color)}>
            <PlayerPortrait name={currentPlayer.name} image={currentPlayer.image} className="h-20 w-20 rounded-ctl" initialsClassName="text-2xl" />
            <div className="min-w-0 flex-1">
              <LiveDot label="On stage" />
              <p className="display mt-1 truncate text-4xl">{currentPlayer.name}</p>
              <p className="text-sm text-lo">{currentPlayer.role} · {currentPlayer.nationality} · {currentPlayer.setName}</p>
            </div>
            <div className="text-right">
              <p className="eyebrow">{leader ? `${leader.shortName} leads` : 'Opening at'}</p>
              <BidTicker lakhs={currentBid || currentPlayer.basePrice} className="display text-6xl text-gold" />
            </div>
            <Button variant="primary" onClick={onOpenDesk} icon={<ArrowRight className="h-4 w-4" />}>Auction Desk</Button>
          </div>
        ) : (
          <EmptyState
            title="Nobody on stage"
            body="Open the Auction Desk and pick a player to start."
            action={<Button variant="primary" onClick={onOpenDesk} icon={<ArrowRight className="h-4 w-4" />}>Open Auction Desk</Button>}
          />
        )}
      </Surface>

      <div className="grid gap-6 lg:grid-cols-2">
        <Surface title="Recent sales" padded={false}>
          <ul className="divide-y divide-line">
            {recent.map((p) => {
              const team = teams.find((t) => t.id === p.teamId);
              return (
                <li key={p.id} className="flex items-center gap-3 px-5 py-3">
                  <PlayerPortrait name={p.name} image={p.image} className="h-10 w-10 rounded-ctl" initialsClassName="text-sm" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{p.name}</p>
                    <p className="text-xs text-lo">{p.role}</p>
                  </div>
                  {team && <TeamCrest logo={team.logo} shortName={team.shortName} color={team.primaryColor || team.color} className="h-7 w-7 text-[9px]" />}
                  <Money lakhs={p.price} className="w-20 text-right font-semibold text-gold" />
                </li>
              );
            })}
            {recent.length === 0 && <li className="px-5 py-10 text-center text-sm text-lo">No sales yet</li>}
          </ul>
        </Surface>

        <Surface title="Spend by team" padded={false}>
          <ul className="space-y-3 p-5">
            {spend.map(({ team, spent: s, count }) => (
              <li key={team.id} className="flex items-center gap-3" style={teamStyle(team.primaryColor || team.color)}>
                <TeamCrest logo={team.logo} shortName={team.shortName} color={team.primaryColor || team.color} className="h-7 w-7 text-[9px]" />
                <span className="w-12 text-sm font-bold">{team.shortName}</span>
                <Meter value={s / maxSpend} tone="team" className="flex-1" />
                <span className="num w-6 text-right text-xs text-lo">{count}</span>
                <Money lakhs={s} className="w-20 text-right text-sm" />
              </li>
            ))}
          </ul>
        </Surface>
      </div>
    </div>
  );
}
