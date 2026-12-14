import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { fetchFromBackend, toLakhs } from '../../utils/api';
import { teamStyle } from '../../lib/teamColor';
import { Button, Meter, Money, PlayerPortrait, StatTile, Surface, TeamCrest } from '../../components/ui';
import { ROLES, type TabProps } from './shared';

interface GlobalBid {
  id: string;
  player_name: string;
  team_code: string;
  amount: number;
  timestamp: string;
}

export default function AnalyticsTab({ sync }: TabProps) {
  const { players: allPlayers, teams } = sync;
  const players = allPlayers.filter((p) => !p.retained);
  const sold = players.filter((p) => p.sold);
  const spent = sold.reduce((sum, p) => sum + (p.price || 0), 0);
  const average = sold.length ? spent / sold.length : 0;
  const totalStartingPurse = teams.reduce((sum, t) => sum + t.startingPurse, 0);
  const premium = sold.length ? sold.reduce((s, p) => s + (p.price || 0) / Math.max(1, p.basePrice), 0) / sold.length : 0;

  const [bids, setBids] = useState<GlobalBid[]>([]);
  const [loading, setLoading] = useState(false);
  const loadBids = useCallback(async () => {
    setLoading(true);
    try {
      setBids(await fetchFromBackend('/auction/all-bids'));
    } catch (error) {
      console.error('Failed to fetch global bids:', error);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void loadBids();
  }, [loadBids]);

  const topBuys = [...sold].sort((a, b) => (b.price || 0) - (a.price || 0)).slice(0, 8);
  const maxTop = Math.max(1, ...topBuys.map((p) => p.price || 0));
  const leaderboard = [...teams].sort((a, b) => (b.totalPoints || 0) - (a.totalPoints || 0));
  const maxPoints = Math.max(1, ...leaderboard.map((t) => t.totalPoints || 0));
  const roleCounts = ROLES.map((r) => ({ role: r, count: sold.filter((p) => p.role === r).length, spent: sold.filter((p) => p.role === r).reduce((s, p) => s + (p.price || 0), 0) }));
  const maxRoleSpend = Math.max(1, ...roleCounts.map((r) => r.spent));

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatTile label="Total spend" value={<Money lakhs={spent} />} sub={`${sold.length} players sold`} accent="gold" />
        <StatTile label="Average price" value={<Money lakhs={Math.round(average)} />} sub="Per player sold" />
        <StatTile label="Over base price" value={sold.length ? `${premium.toFixed(1)}×` : '—'} sub="Average sale ÷ base price" />
        <StatTile
          label="Purse used"
          value={`${totalStartingPurse ? Math.round((spent / totalStartingPurse) * 100) : 0}%`}
          sub="Of all teams' auction purses"
          progress={totalStartingPurse ? spent / totalStartingPurse : 0}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Surface title="Top buys" padded={false}>
          <ul className="space-y-2.5 p-5">
            {topBuys.map((p, i) => {
              const team = teams.find((t) => t.id === p.teamId);
              return (
                <li key={p.id} className="flex items-center gap-3" style={teamStyle(team?.primaryColor || team?.color)}>
                  <span className="num w-4 text-xs text-lo">{i + 1}</span>
                  <PlayerPortrait name={p.name} image={p.image} className="h-8 w-8 rounded-[6px]" initialsClassName="text-[10px]" />
                  <div className="min-w-0 flex-1">
                    <div className="flex justify-between gap-2 text-sm">
                      <span className="truncate font-semibold">{p.name}</span>
                      <span className="text-xs text-lo">{team?.shortName}</span>
                    </div>
                    <Meter value={(p.price || 0) / maxTop} tone="team" className="mt-1" />
                  </div>
                  <Money lakhs={p.price} className="w-20 text-right font-semibold text-gold" />
                </li>
              );
            })}
            {topBuys.length === 0 && <li className="py-8 text-center text-sm text-lo">No sales yet</li>}
          </ul>
        </Surface>

        <Surface title="Team points" padded={false}>
          <ul className="space-y-2.5 p-5">
            {leaderboard.map((t, i) => (
              <li key={t.id} className="flex items-center gap-3" style={teamStyle(t.primaryColor || t.color)}>
                <span className={`num w-4 text-xs ${i === 0 ? 'text-gold' : 'text-lo'}`}>{i + 1}</span>
                <TeamCrest logo={t.logo} shortName={t.shortName} color={t.primaryColor || t.color} className="h-7 w-7 text-[9px]" />
                <span className="w-12 text-sm font-bold">{t.shortName}</span>
                <Meter value={(t.totalPoints || 0) / maxPoints} tone="team" className="flex-1" />
                <span className="num w-12 text-right text-sm font-semibold">{t.totalPoints || 0}</span>
              </li>
            ))}
          </ul>
        </Surface>
      </div>

      <Surface title="Spend by role">
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {roleCounts.map((r) => (
            <div key={r.role}>
              <div className="flex items-baseline justify-between">
                <p className="text-sm font-semibold">{r.role}</p>
                <p className="num text-xs text-lo">{r.count} sold</p>
              </div>
              <Money lakhs={r.spent} className="display mt-1 block text-3xl" />
              <Meter value={r.spent / maxRoleSpend} className="mt-2" />
            </div>
          ))}
        </div>
      </Surface>

      <Surface
        title="Bid timeline"
        padded={false}
        action={<Button size="sm" onClick={loadBids} icon={<RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />}>Refresh</Button>}
      >
        <div className="scroll-thin max-h-[28rem] overflow-auto">
          <table className="w-full text-sm">
            <thead className="sticky top-0 bg-ink-900">
              <tr className="border-b border-line text-left">
                <th className="eyebrow px-5 py-3 font-semibold">Time</th>
                <th className="eyebrow px-5 py-3 font-semibold">Player</th>
                <th className="eyebrow px-5 py-3 font-semibold">Team</th>
                <th className="eyebrow px-5 py-3 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {bids.map((b) => (
                <tr key={b.id} className="hover:bg-white/[0.02]">
                  <td className="num whitespace-nowrap px-5 py-2.5 text-xs text-lo">{new Date(b.timestamp).toLocaleTimeString()}</td>
                  <td className="px-5 py-2.5 font-medium">{b.player_name}</td>
                  <td className="px-5 py-2.5 text-mid">{b.team_code}</td>
                  <td className="px-5 py-2.5 text-right"><Money lakhs={toLakhs(b.amount)} className="font-semibold text-gold" /></td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && bids.length === 0 && <p className="py-10 text-center text-sm text-lo">No bids yet</p>}
          {loading && bids.length === 0 && <p className="py-10 text-center text-sm text-lo">Loading…</p>}
        </div>
      </Surface>
    </div>
  );
}
