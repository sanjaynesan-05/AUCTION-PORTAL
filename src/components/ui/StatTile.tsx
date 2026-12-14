import type { ReactNode } from 'react';

interface StatTileProps {
  label: string;
  value: ReactNode;
  /** Secondary line under the value */
  sub?: ReactNode;
  /** 0–1: draws a thin bar along the bottom */
  progress?: number;
  accent?: 'gold' | 'team' | 'none';
}

export function StatTile({ label, value, sub, progress, accent = 'none' }: StatTileProps) {
  const bar = accent === 'team' ? 'bg-team' : 'bg-gold';
  return (
    <div className="surface relative overflow-hidden px-5 pb-5 pt-4">
      <p className="eyebrow">{label}</p>
      <p className={`display num mt-2 text-5xl ${accent === 'gold' ? 'text-gold' : accent === 'team' ? 'text-team' : 'text-hi'}`}>
        {value}
      </p>
      {sub && <p className="mt-1.5 text-xs text-mid">{sub}</p>}
      {progress !== undefined && (
        <div className="absolute inset-x-0 bottom-0 h-[3px] bg-white/[0.04]">
          <div className={`h-full ${bar} transition-[width] duration-swing ease-snap`} style={{ width: `${Math.max(0, Math.min(1, progress)) * 100}%` }} />
        </div>
      )}
    </div>
  );
}

/** Horizontal meter for purses and spend. */
export function Meter({ value, className = '', tone = 'gold' }: { value: number; className?: string; tone?: 'gold' | 'team' | 'live' }) {
  const fill = tone === 'team' ? 'bg-team' : tone === 'live' ? 'bg-live' : 'bg-gold';
  return (
    <div className={`h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06] ${className}`}>
      <div className={`h-full rounded-full ${fill} transition-[width] duration-swing ease-snap`} style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%` }} />
    </div>
  );
}
