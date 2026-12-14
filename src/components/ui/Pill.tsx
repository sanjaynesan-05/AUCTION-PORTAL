import type { ReactNode } from 'react';

type Tone = 'neutral' | 'gold' | 'live' | 'unsold' | 'team' | 'ok';

const TONE: Record<Tone, string> = {
  neutral: 'bg-white/[0.05] text-mid border-line',
  gold: 'bg-gold/10 text-gold border-gold/30',
  live: 'bg-live/10 text-live border-live/30',
  unsold: 'bg-unsold/10 text-unsold border-unsold/25',
  team: 'bg-team/15 text-team border-team/35',
  ok: 'bg-emerald-400/10 text-emerald-300 border-emerald-400/25',
};

export function Pill({ tone = 'neutral', children, className = '' }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={`inline-flex h-6 items-center gap-1.5 rounded-ctl border px-2 text-2xs font-semibold uppercase ${TONE[tone]} ${className}`}
    >
      {children}
    </span>
  );
}

/** The only glowing element in the system. */
export function LiveDot({ label = 'Live', className = '' }: { label?: string | null; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 text-2xs font-bold uppercase tracking-[0.18em] text-live ${className}`}>
      <span className="relative flex h-2 w-2">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-live opacity-60" />
        <span className="relative inline-flex h-2 w-2 rounded-full bg-live shadow-[0_0_10px_rgba(255,59,48,0.7)]" />
      </span>
      {label}
    </span>
  );
}

const ROLE_SHORT: Record<string, string> = {
  batter: 'BAT',
  batsman: 'BAT',
  bowler: 'BOWL',
  'all-rounder': 'AR',
  allrounder: 'AR',
  wicketkeeper: 'WK',
  'wicket-keeper': 'WK',
};

export function RolePill({ role }: { role: string }) {
  const short = ROLE_SHORT[role.trim().toLowerCase()] ?? role.slice(0, 4).toUpperCase();
  return <Pill>{short}</Pill>;
}
