import { forwardRef, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from 'react';

const CONTROL =
  'h-10 w-full rounded-ctl border border-line bg-ink-800 px-3 text-sm text-hi placeholder:text-lo ' +
  'transition-colors duration-snap hover:border-white/15 focus:border-gold/60 focus:outline-none focus:ring-2 focus:ring-gold/20 ' +
  'disabled:opacity-50';

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return (
    <label className="block">
      <span className="eyebrow mb-1.5 block">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-lo">{hint}</span>}
    </label>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { leading?: ReactNode }>(
  function Input({ className = '', leading, ...rest }, ref) {
    if (!leading) return <input ref={ref} className={`${CONTROL} ${className}`} {...rest} />;
    return (
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-lo">{leading}</span>
        <input ref={ref} className={`${CONTROL} pl-9 ${className}`} {...rest} />
      </div>
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement>>(function Select(
  { className = '', children, ...rest },
  ref,
) {
  return (
    <select ref={ref} className={`${CONTROL} appearance-none bg-[length:16px] bg-[right_10px_center] bg-no-repeat pr-8 ${className}`}
      style={{ backgroundImage: "url(\"data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%236B7180' stroke-width='2'><path d='m6 9 6 6 6-6'/></svg>\")" }}
      {...rest}
    >
      {children}
    </select>
  );
});
