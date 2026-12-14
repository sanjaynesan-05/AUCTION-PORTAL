import { lazy, Suspense, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BarChart3, Gavel, LayoutDashboard, LogOut, Settings, Shield, Users, X } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { useAuctionSync } from '../hooks/useAuctionSync';
import { teamStyle } from '../lib/teamColor';
import { BidTicker, IconButton, LiveDot, Pill, PlayerPortrait } from '../components/ui';
import Overview from './admin/Overview';
import AuctionDesk from './admin/AuctionDesk';

// Less-used tabs load on demand
const PlayersTab = lazy(() => import('./admin/PlayersTab'));
const TeamsTab = lazy(() => import('./admin/TeamsTab'));
const AnalyticsTab = lazy(() => import('./admin/AnalyticsTab'));
const SettingsTab = lazy(() => import('./admin/SettingsTab'));

const TABS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'desk', label: 'Auction Desk', icon: Gavel },
  { id: 'players', label: 'Players', icon: Users },
  { id: 'teams', label: 'Teams', icon: Shield },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
] as const;
type TabId = (typeof TABS)[number]['id'];

export default function AdminPanel() {
  const { user, logout } = useRole();
  const navigate = useNavigate();
  const sync = useAuctionSync();
  const { connected, loadError, currentPlayer, currentBid, currentBidder, teams, mode } = sync;

  // The tab lives in the URL (?tab=desk) so a refresh keeps you where you were
  const [params, setParams] = useSearchParams();
  const tab: TabId = (TABS.find((t) => t.id === params.get('tab'))?.id ?? 'overview') as TabId;
  const setTab = (id: TabId) => setParams(id === 'overview' ? {} : { tab: id }, { replace: true });

  const [actionError, setActionError] = useState<string | null>(null);
  const leader = teams.find((t) => t.id === currentBidder);

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const props = { sync, onError: setActionError };

  return (
    <div className="flex min-h-screen bg-ink-950" style={teamStyle(leader?.primaryColor || leader?.color)}>
      {/* Left rail: icons + labels, icons only on narrower screens */}
      <aside className="sticky top-0 hidden h-screen w-16 shrink-0 flex-col border-r border-line bg-ink-900 md:flex xl:w-60">
        <div className="flex h-16 items-center gap-3 border-b border-line px-4 xl:px-5">
          <span className="display flex h-8 w-8 shrink-0 items-center justify-center rounded-ctl bg-gold text-sm text-ink-950">IPL</span>
          <span className="hidden xl:block">
            <span className="display-wide block text-xs text-hi">Auction 2027</span>
            <span className="text-2xs text-lo">{mode === 'MEGA' ? 'Mega auction' : 'Mini auction'} · Admin</span>
          </span>
        </div>
        <nav className="flex-1 space-y-1 p-2 xl:p-3">
          {TABS.map(({ id, label, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                title={label}
                className={`relative flex h-10 w-full items-center gap-3 rounded-ctl px-3 text-sm font-medium transition-colors duration-snap
                  ${active ? 'bg-white/[0.07] text-hi' : 'text-lo hover:bg-white/[0.04] hover:text-mid'}`}
              >
                {active && <span className="absolute left-0 top-2 h-6 w-0.5 rounded-full bg-gold" />}
                <Icon className={`h-[18px] w-[18px] shrink-0 ${active ? 'text-gold' : ''}`} />
                <span className="hidden xl:inline">{label}</span>
              </button>
            );
          })}
        </nav>
        <div className="border-t border-line p-3">
          <div className="flex items-center gap-2">
            <span className="hidden min-w-0 flex-1 xl:block">
              <span className="block truncate text-sm font-semibold">{user?.username}</span>
              <span className="text-2xs text-lo">Administrator</span>
            </span>
            <IconButton label="Sign out" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
            </IconButton>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Top bar: what's live right now, visible from every tab */}
        <header className="sticky top-0 z-30 flex h-16 items-center gap-4 border-b border-line bg-ink-950/85 px-4 backdrop-blur-md sm:px-6">
          <h1 className="display text-2xl">{TABS.find((t) => t.id === tab)?.label}</h1>
          {currentPlayer ? (
            <button
              onClick={() => setTab('desk')}
              className="ml-auto flex min-w-0 items-center gap-3 rounded-ctl border border-line bg-ink-900 py-1.5 pl-1.5 pr-4 transition-colors hover:border-white/15"
              title="Open the Auction Desk"
            >
              <PlayerPortrait name={currentPlayer.name} image={currentPlayer.image} className="h-9 w-9 rounded-[6px]" initialsClassName="text-sm" />
              <span className="hidden min-w-0 text-left sm:block">
                <span className="block truncate text-sm font-semibold">{currentPlayer.name}</span>
                <span className="block text-2xs text-lo">{leader ? `${leader.shortName} leads` : 'No bids yet'}</span>
              </span>
              <BidTicker lakhs={currentBid || currentPlayer.basePrice} className="display text-3xl text-gold" />
            </button>
          ) : (
            <span className="ml-auto text-sm text-lo">No player on stage</span>
          )}
          {connected ? <LiveDot /> : <Pill tone="live">Offline</Pill>}
          <IconButton label="Sign out" onClick={handleLogout} className="md:hidden">
            <LogOut className="h-4 w-4" />
          </IconButton>
        </header>

        {/* Bottom tabs on phones */}
        <nav className="scroll-thin flex gap-1 overflow-x-auto border-b border-line px-3 py-2 md:hidden">
          {TABS.map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setTab(id)}
              className={`h-8 shrink-0 rounded-ctl px-3 text-xs font-semibold ${tab === id ? 'bg-white/[0.08] text-hi' : 'text-lo'}`}
            >
              {label}
            </button>
          ))}
        </nav>

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {(loadError || actionError) && (
            <div className="mb-6 flex items-start justify-between gap-4 rounded-ctl border border-live/30 bg-live/10 px-4 py-3 text-sm text-red-200">
              <span>{actionError || `Can't reach the backend (${loadError}). Is it running on http://localhost:8000?`}</span>
              {actionError && (
                <button onClick={() => setActionError(null)} className="text-red-300 hover:text-white" aria-label="Dismiss">
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}

          <Suspense fallback={<p className="py-20 text-center text-sm text-lo">Loading…</p>}>
            {tab === 'overview' && <Overview {...props} onOpenDesk={() => setTab('desk')} />}
            {tab === 'desk' && <AuctionDesk {...props} />}
            {tab === 'players' && <PlayersTab {...props} />}
            {tab === 'teams' && <TeamsTab {...props} />}
            {tab === 'analytics' && <AnalyticsTab {...props} />}
            {tab === 'settings' && <SettingsTab {...props} />}
          </Suspense>
        </main>
      </div>
    </div>
  );
}
