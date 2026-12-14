import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Search } from 'lucide-react';
import { fetchFromBackend } from '../utils/api';
import { mapPlayer, mapTeam, isOverseas, type Player, type Team } from '../store/useAuctionStore';
import { EmptyState, Input, Money, Pill, PlayerPortrait, RolePill, Segmented, TeamCrest } from '../components/ui';
import { teamStyle } from '../lib/teamColor';

type View = 'pool' | 'retained';

/** Public roster: everyone in the auction pool, grouped by set, plus the retained squads. */
export default function PlayersPage() {
  const [players, setPlayers] = useState<Player[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [view, setView] = useState<View>('pool');

  useEffect(() => {
    Promise.all([fetchFromBackend('/players/'), fetchFromBackend('/teams/leaderboard')])
      .then(([ps, ts]) => {
        setPlayers((ps as unknown[]).map(mapPlayer));
        setTeams((ts as unknown[]).map(mapTeam));
      })
      .catch(err => setError(err instanceof Error ? err.message : String(err)))
      .finally(() => setLoading(false));
  }, []);

  const teamById = useMemo(() => new Map(teams.map(t => [t.id, t])), [teams]);
  const pool = players.filter(p => !p.retained);
  const retained = players.filter(p => p.retained);

  const q = search.trim().toLowerCase();
  const filtered = (view === 'pool' ? pool : retained).filter(
    p => !q || p.name.toLowerCase().includes(q) || p.role.toLowerCase().includes(q) || p.nationality.toLowerCase().includes(q)
  );

  // Pool: by set in auction order. Retained: by team.
  const groups = useMemo(() => {
    const map = new Map<string, { key: string; label: string; order: number; team?: Team; players: Player[] }>();
    for (const p of filtered) {
      const team = view === 'retained' && p.teamId ? teamById.get(p.teamId) : undefined;
      const key = team ? team.id : p.setName || 'Unassigned';
      if (!map.has(key)) {
        map.set(key, { key, label: team ? team.name : p.setName || 'Unassigned', order: team ? 0 : p.setNumber, team, players: [] });
      }
      map.get(key)!.players.push(p);
    }
    return [...map.values()].sort((a, b) => a.order - b.order || a.label.localeCompare(b.label));
  }, [filtered, view, teamById]);

  const anchor = (key: string) => `set-${key.replace(/[^a-z0-9]+/gi, '-')}`;

  return (
    <div className="stage grain min-h-screen">
      <header className="relative z-10 mx-auto max-w-7xl px-5 pb-6 pt-8 sm:px-8">
        <Link to="/login" className="inline-flex items-center gap-1.5 text-xs text-lo transition-colors hover:text-hi">
          <ArrowLeft className="h-3.5 w-3.5" /> Sign in
        </Link>
        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow text-gold">IPL Auction 2027</p>
            <h1 className="display mt-1 text-[clamp(3rem,8vw,5.5rem)] leading-[0.85] text-hi">Player roster</h1>
            <p className="mt-3 text-sm text-mid">
              <span className="num text-hi">{pool.length}</span> in the auction ·{' '}
              <span className="num text-hi">{retained.length}</span> retained by teams
            </p>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <Segmented
              value={view}
              onChange={setView}
              options={[
                { value: 'pool', label: 'Auction pool', count: pool.length },
                { value: 'retained', label: 'Retained', count: retained.length },
              ]}
            />
            <div className="sm:w-72">
              <Input
                leading={<Search className="h-4 w-4" />}
                placeholder="Search name, role, nation"
                value={search}
                onChange={e => setSearch(e.target.value)}
                aria-label="Search players"
              />
            </div>
          </div>
        </div>
      </header>

      {/* Set / team jump bar */}
      {!loading && !error && groups.length > 1 && (
        <nav className="sticky top-0 z-20 border-y border-line bg-ink-950/80 backdrop-blur-xl">
          <div className="scroll-thin mx-auto flex max-w-7xl gap-1 overflow-x-auto px-5 py-2 sm:px-8">
            {groups.map(g => (
              <a
                key={g.key}
                href={`#${anchor(g.key)}`}
                className="whitespace-nowrap rounded-ctl px-3 py-1.5 text-xs font-semibold text-mid transition-colors hover:bg-white/[0.06] hover:text-hi"
              >
                {g.team ? g.team.shortName : g.label}
                <span className="num ml-1.5 text-lo">{g.players.length}</span>
              </a>
            ))}
          </div>
        </nav>
      )}

      <main className="relative z-10 mx-auto max-w-7xl px-5 pb-20 pt-6 sm:px-8">
        {loading && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className="surface aspect-[3/4] animate-pulse" />
            ))}
          </div>
        )}
        {error && (
          <EmptyState className="py-20" title="Can’t load the roster" body={`The auction server didn’t answer: ${error}`} />
        )}
        {!loading && !error && filtered.length === 0 && (
          <EmptyState className="py-20" title="No players match" body="Try a different name, role or nation." />
        )}

        {!loading && !error && groups.map(g => (
          <section key={g.key} id={anchor(g.key)} className="scroll-mt-16 pb-10" style={g.team ? teamStyle(g.team.color) : undefined}>
            <div className="mb-4 flex items-center gap-3 border-b border-line pb-3">
              {g.team && <TeamCrest logo={g.team.logo} shortName={g.team.shortName} color={g.team.color} className="h-9 w-9" />}
              <h2 className="display text-3xl text-hi">{g.label}</h2>
              <span className="num text-sm text-lo">{g.players.length}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5 xl:grid-cols-6">
              {g.players.map(p => (
                <PlayerCard key={p.id} player={p} team={p.teamId ? teamById.get(p.teamId) : undefined} />
              ))}
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}

function PlayerCard({ player: p, team }: { player: Player; team?: Team }) {
  const soldInAuction = p.sold && !p.retained;
  return (
    <article
      className="surface group overflow-hidden transition-[transform,border-color] duration-200 hover:-translate-y-0.5 hover:border-white/15"
      style={team ? teamStyle(team.color) : undefined}
    >
      <div className="relative">
        <PlayerPortrait
          name={p.name}
          image={p.image}
          className={`aspect-[4/5] w-full rounded-none ${p.unsold ? 'opacity-50 grayscale' : ''}`}
          initialsClassName="text-4xl"
        />
        <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-ink-900 to-transparent" />
        <div className="absolute left-2 top-2 flex gap-1">
          <RolePill role={p.role} />
          {isOverseas(p) && <Pill>OS</Pill>}
        </div>
        {team && (
          <TeamCrest logo={team.logo} shortName={team.shortName} color={team.color} className="absolute right-2 top-2 h-8 w-8" />
        )}
        {soldInAuction && <div className="absolute inset-x-0 bottom-0 h-0.5 bg-team" />}
      </div>
      <div className="px-3 pb-3 pt-2">
        <h3 className="truncate text-sm font-bold text-hi">{p.name}</h3>
        <p className="truncate text-xs text-lo">
          {p.nationality}{p.age ? ` · ${p.age}` : ''}
        </p>
        <div className="mt-2 flex items-center justify-between gap-2">
          {soldInAuction ? (
            <>
              <span className="text-2xs font-bold uppercase tracking-wider text-team">{team?.shortName ?? 'Sold'}</span>
              <Money lakhs={p.price ?? 0} className="text-sm font-bold text-gold" />
            </>
          ) : p.retained ? (
            <>
              <span className="text-2xs font-bold uppercase tracking-wider text-team">Retained</span>
              <span className="num text-xs text-lo">{p.points} pts</span>
            </>
          ) : p.unsold ? (
            <>
              <Pill tone="unsold">Unsold</Pill>
              <Money lakhs={p.basePrice} className="text-xs text-lo" />
            </>
          ) : (
            <>
              <span className="num text-xs text-lo">{p.points} pts</span>
              <span className="text-xs text-lo">
                Base <Money lakhs={p.basePrice} className="font-semibold text-mid" />
              </span>
            </>
          )}
        </div>
      </div>
    </article>
  );
}
