import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Bot, Lock, User as UserIcon, Users } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { mockUsers, homeRoute, TEAM_CODES } from '../data/mockUsers';
import { fetchFromBackend } from '../utils/api';
import { mapTeam, type Team } from '../store/useAuctionStore';
import { Button, Field, GlassPanel, Input, TeamCrest } from '../components/ui';
import { teamStyle } from '../lib/teamColor';

export default function Login() {
  const [credentials, setCredentials] = useState({ username: '', password: '' });
  const [error, setError] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [teams, setTeams] = useState<Team[]>([]);
  const passwordRef = useRef<HTMLInputElement>(null);
  const { login } = useRole();
  const navigate = useNavigate();

  // Crests for the team picker; plain codes if the server isn't up yet
  useEffect(() => {
    fetchFromBackend('/teams/leaderboard')
      .then(ts => setTeams((ts as unknown[]).map(mapTeam)))
      .catch(() => undefined);
  }, []);

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setIsLoading(true);

    // A very brief loading state for feedback
    setTimeout(() => {
      const user = mockUsers.find(u =>
        u.username === credentials.username.trim().toLowerCase() &&
        u.password === credentials.password
      );

      if (user) {
        login(user);
        navigate(homeRoute(user));
      } else {
        setError('That username and password don’t match.');
        setIsLoading(false);
      }
    }, 300);
  };

  // Picking a team only fills in its username; the password is still required,
  // so nobody on the network can bid for a team that isn't theirs.
  const pickTeam = (code: string) => {
    setCredentials({ username: code.toLowerCase(), password: '' });
    setError('');
    passwordRef.current?.focus();
  };

  const picked = credentials.username.trim().toUpperCase();
  const pickedTeam = teams.find(t => t.shortName === picked);

  return (
    <div className="stage grain min-h-screen" style={pickedTeam ? teamStyle(pickedTeam.color) : undefined}>
      <div className="relative z-10 mx-auto grid min-h-screen max-w-6xl items-center gap-10 px-5 py-10 sm:px-8 lg:grid-cols-[1.1fr_minmax(0,440px)] lg:gap-16">
        {/* Event mark (below the form on phones, where teams sign in) */}
        <div className="order-2 lg:order-1">
          <div className="hidden items-center gap-3 lg:flex">
            <span className="flex h-10 w-10 items-center justify-center rounded-ctl bg-gold text-xs font-black text-ink-950">IPL</span>
            <span className="eyebrow text-mid">Auction portal</span>
          </div>
          <h1 className="display mt-6 text-[clamp(4rem,12vw,9.5rem)] leading-[0.8] text-hi">
            Auction
            <span className="block text-gold">2027</span>
          </h1>
          <div className="mt-6 h-px w-24 bg-gradient-to-r from-gold to-transparent" />
          <p className="mt-5 max-w-md text-base text-mid">
            Ten franchises, one hammer. Sign in to run the room, put it on the big screen or bid for your team.
          </p>

          <Link
            to="/simulator"
            className="surface group mt-8 flex max-w-md items-center gap-4 px-4 py-3.5 transition-colors hover:border-gold/40"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-ctl border border-gold/30 bg-gold/10 text-gold">
              <Bot className="h-5 w-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-hi">Play solo against the computer</span>
              <span className="block text-xs text-lo">Mega or 2027 mini auction · 9 computer teams · no sign-in</span>
            </span>
            <ArrowRight className="h-4 w-4 text-lo transition-transform group-hover:translate-x-0.5 group-hover:text-gold" />
          </Link>
          <Link to="/players" className="mt-3 inline-flex items-center gap-1.5 text-xs text-lo transition-colors hover:text-hi">
            <Users className="h-3.5 w-3.5" /> Browse the player roster
          </Link>
        </div>

        {/* Sign in */}
        <div className="order-1 lg:order-2">
          <div className="mb-4 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-8 w-8 items-center justify-center rounded-ctl bg-gold text-2xs font-black text-ink-950">IPL</span>
            <span className="display text-2xl text-hi">Auction <span className="text-gold">2027</span></span>
          </div>
          <GlassPanel padded={false} className="overflow-hidden">
            <div className="h-1 bg-team" />
            <div className="p-6 sm:p-8">
              <h2 className="display text-4xl text-hi">Sign in</h2>
              <p className="mt-1 text-sm text-mid">Admin, presenter or team.</p>

              <form onSubmit={handleLogin} className="mt-6 space-y-4">
                <Field label="Username">
                  <Input
                    id="username"
                    leading={<UserIcon className="h-4 w-4" />}
                    value={credentials.username}
                    onChange={e => setCredentials(prev => ({ ...prev, username: e.target.value }))}
                    placeholder="Enter your username"
                    autoComplete="username"
                    required
                    aria-label="Username"
                    aria-describedby={error ? 'login-error' : undefined}
                  />
                </Field>
                <Field label="Password">
                  <Input
                    ref={passwordRef}
                    id="password"
                    type="password"
                    leading={<Lock className="h-4 w-4" />}
                    value={credentials.password}
                    onChange={e => setCredentials(prev => ({ ...prev, password: e.target.value }))}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    required
                    aria-label="Password"
                    aria-describedby={error ? 'login-error' : undefined}
                  />
                </Field>

                {error && (
                  <p id="login-error" role="alert" aria-live="polite" className="rounded-ctl border border-live/30 bg-live/10 px-3 py-2.5 text-sm text-live">
                    {error}
                  </p>
                )}

                <Button type="submit" variant="primary" size="lg" disabled={isLoading} className="w-full">
                  {isLoading ? 'Signing in…' : <>Sign in <ArrowRight className="h-4 w-4" /></>}
                </Button>
              </form>

              {/* Team picker: fills in the username, the team still types its password */}
              <div className="mt-7 border-t border-line pt-5">
                <p className="eyebrow">Bidding for a team? Tap it</p>
                <div className="mt-3 grid grid-cols-5 gap-2">
                  {TEAM_CODES.map(code => {
                    const team = teams.find(t => t.shortName === code);
                    const active = picked === code;
                    return (
                      <button
                        key={code}
                        type="button"
                        onClick={() => pickTeam(code)}
                        style={team ? teamStyle(team.color) : undefined}
                        aria-pressed={active}
                        className={`flex flex-col items-center gap-1 rounded-ctl border py-2 transition-colors ${
                          active ? 'border-team/60 bg-team/15' : 'border-line bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.06]'
                        }`}
                      >
                        <TeamCrest logo={team?.logo} shortName={code} color={team?.color} className="h-8 w-8" />
                        <span className={`text-2xs font-bold tracking-wider ${active ? 'text-hi' : 'text-mid'}`}>{code}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </GlassPanel>
        </div>
      </div>
    </div>
  );
}
