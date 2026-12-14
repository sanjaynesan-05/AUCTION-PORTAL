import type { ReactNode } from 'react';

export function EmptyState({ title, body, action, className = '' }: { title: string; body?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-col items-center justify-center px-6 py-16 text-center ${className}`}>
      <div className="mb-5 h-px w-16 bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
      <h2 className="display text-4xl text-hi">{title}</h2>
      {body && <p className="mt-3 max-w-md text-sm text-mid">{body}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}
