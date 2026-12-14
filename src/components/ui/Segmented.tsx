import type { ReactNode } from 'react';

interface SegmentedProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: ReactNode; count?: number }[];
  className?: string;
}

/** Compact tab/filter switch. */
export function Segmented<T extends string>({ value, onChange, options, className = '' }: SegmentedProps<T>) {
  return (
    <div role="tablist" className={`inline-flex rounded-ctl border border-line bg-ink-900 p-0.5 ${className}`}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.value)}
            className={`flex h-8 items-center gap-1.5 rounded-[6px] px-3 text-xs font-semibold transition-colors duration-snap
              ${active ? 'bg-white/[0.08] text-hi' : 'text-lo hover:text-mid'}`}
          >
            {o.label}
            {o.count !== undefined && <span className={`num ${active ? 'text-gold' : 'text-lo'}`}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}
