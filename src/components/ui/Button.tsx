import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';

type Variant = 'primary' | 'ghost' | 'danger' | 'team';
type Size = 'sm' | 'md' | 'lg' | 'xl';

const VARIANT: Record<Variant, string> = {
  // Gold is the one accent: reserve it for the main action on a screen
  primary: 'bg-gold text-ink-950 hover:bg-gold-soft active:bg-gold-deep',
  ghost: 'bg-white/[0.04] text-hi border border-line hover:bg-white/[0.08] hover:border-white/15',
  danger: 'bg-transparent text-live border border-live/40 hover:bg-live/10',
  // Takes the --team colour of a parent
  team: 'bg-team text-ink-950 hover:brightness-110',
};

const SIZE: Record<Size, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2',
  xl: 'h-16 px-8 text-xl gap-3',
};

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  icon?: ReactNode;
  /** Keyboard hint shown at the right edge, e.g. "S" */
  kbd?: string;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'ghost', size = 'md', icon, kbd, className = '', children, ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      className={`inline-flex items-center justify-center rounded-ctl font-semibold tracking-wide select-none
        transition-[background-color,border-color,filter,transform] duration-snap ease-snap active:scale-[0.98]
        disabled:opacity-40 disabled:pointer-events-none ${VARIANT[variant]} ${SIZE[size]} ${className}`}
      {...rest}
    >
      {icon}
      {children}
      {kbd && (
        <kbd className="ml-1 rounded-[4px] border border-current/20 px-1.5 text-[0.7em] font-semibold opacity-60">{kbd}</kbd>
      )}
    </button>
  );
});

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  children: ReactNode;
}

export function IconButton({ label, children, className = '', ...rest }: IconButtonProps) {
  return (
    <button
      aria-label={label}
      title={label}
      className={`inline-flex h-9 w-9 items-center justify-center rounded-ctl text-mid transition-colors duration-snap
        hover:bg-white/[0.06] hover:text-hi disabled:opacity-40 ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
