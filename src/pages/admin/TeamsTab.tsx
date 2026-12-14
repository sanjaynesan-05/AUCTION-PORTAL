import { isOverseas, MAX_OVERSEAS, MAX_SQUAD_SIZE, type Player } from '../../store/useAuctionStore';
import { teamStyle } from '../../lib/teamColor';
import { Meter, Money, Pill, TeamCrest } from '../../components/ui';
import { ROLES, type TabProps } from './shared';

const ROLE_LABEL: Record<string, string> = { Batter: 'Batters', Bowler: 'Bowlers', 'All-rounder': 'All-rounders', Wicketkeeper: 'Keepers' };

export default function TeamsTab({ sync }: TabProps) {
  const { players: allPlayers, teams } = sync;
  const ordered = [...teams].sort((a, b) => (a.rank || 99) - (b.rank || 99));

  return (
    <div className="grid gap-5 md:grid-cols-2 2xl:grid-cols-3">
      {ordered.map((team) => {
        const color = team.primaryColor || team.color;
        const squad = allPlayers.filter((p) => p.teamId === team.id && p.sold);
        const spent = squad.reduce((sum, p) => sum + (p.price || 0), 0);
        const overseas = squad.filter(isOverseas).length;
        const byRole = (role: string) => squad.filter((p) => p.role === role);
        const other = squad.filter((p) => !(ROLES as readonly string[]).includes(p.role));

        return (
          <section key={team.id} className="surface overflow-hidden" style={teamStyle(color)}>
            <header className="relative border-b border-line p-5">
              <div className="absolute inset-x-0 top-0 h-1 bg-team" />
              <div className="flex items-center gap-4">
                <TeamCrest logo={team.logo} shortName={team.shortName} color={color} className="h-12 w-12 text-xs" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <h3 className="display text-3xl text-team">{team.shortName}</h3>
                    {team.rank && <Pill tone="gold">#{team.rank}</Pill>}
                  </div>
                  <p className="truncate text-xs text-lo">{team.name}</p>
                </div>
                {team.totalPoints !== undefined && (
                  <div className="text-right">
                    <p className="eyebrow">Points</p>
                    <p className="display num text-3xl">{team.totalPoints}</p>
                  </div>
                )}
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3 text-sm">
                <div><p className="eyebrow">Purse left</p><Money lakhs={team.purse} className="mt-1 block text-lg font-semibold text-gold" /></div>
                <div><p className="eyebrow">Spent</p><Money lakhs={spent} className="mt-1 block text-lg font-semibold" /></div>
                <div>
                  <p className="eyebrow">Squad · OS</p>
                  <p className="num mt-1 text-lg font-semibold">
                    {squad.length}<span className="text-lo">/{MAX_SQUAD_SIZE}</span> · <span className={overseas > MAX_OVERSEAS ? 'text-live' : ''}>{overseas}</span>
                  </p>
                </div>
              </div>
              <Meter value={team.startingPurse ? team.purse / team.startingPurse : 0} tone="team" className="mt-4" />
            </header>

            <div className="scroll-thin max-h-72 space-y-4 overflow-y-auto p-5">
              {[...ROLES.map((r) => [ROLE_LABEL[r], byRole(r)] as const), ['Other', other] as const]
                .filter(([, list]) => list.length > 0)
                .map(([label, list]) => (
                  <div key={label}>
                    <p className="eyebrow mb-1.5">{label} · {list.length}</p>
                    <ul className="space-y-1">
                      {(list as Player[]).map((p) => (
                        <li key={p.id} className="flex items-center justify-between gap-3 text-sm">
                          <span className="truncate">
                            {p.name}
                            {isOverseas(p) && <span className="ml-1.5 text-2xs text-lo">OS</span>}
                          </span>
                          {p.retained ? <span className="text-xs text-lo">Retained</span> : <Money lakhs={p.price} className="text-gold" />}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              {squad.length === 0 && <p className="py-6 text-center text-sm text-lo">No players yet</p>}
            </div>
          </section>
        );
      })}
    </div>
  );
}
