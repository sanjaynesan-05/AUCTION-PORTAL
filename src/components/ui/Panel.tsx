import type { HTMLAttributes, ReactNode } from 'react';

interface PanelProps extends Omit<HTMLAttributes<HTMLDivElement>, 'title'> {
  /** Small uppercase label in the header */
  title?: ReactNode;
  /** Right side of the header: a count, a button */
  action?: ReactNode;
  padded?: boolean;
}

function Header({ title, action }: Pick<PanelProps, 'title' | 'action'>) {
  if (!title && !action) return null;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3.5">
      {title && <h3 className="eyebrow text-mid">{title}</h3>}
      {action}
    </div>
  );
}

/** Solid card. The default container on working screens. */
export function Surface({ title, action, padded = true, className = '', children, ...rest }: PanelProps) {
  return (
    <section className={`surface ${className}`} {...rest}>
      <Header title={title} action={action} />
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </section>
  );
}

/** Glass card. Only for layers that sit on the stage; keep to three or fewer on screen. */
export function GlassPanel({ title, action, padded = true, className = '', children, ...rest }: PanelProps) {
  return (
    <section className={`glass ${className}`} {...rest}>
      <Header title={title} action={action} />
      <div className={padded ? 'p-5' : ''}>{children}</div>
    </section>
  );
}
