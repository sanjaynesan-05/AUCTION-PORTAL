/** Route loading screen: the event mark over a thin gold line that sweeps while the page loads. */
export function LoadingScreen({ message = 'Loading' }: { message?: string }) {
  return (
    <div className="stage flex min-h-screen flex-col items-center justify-center gap-6" role="status" aria-live="polite">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-ctl bg-gold text-2xs font-black text-ink-950">IPL</span>
        <span className="display text-3xl text-hi">Auction 2027</span>
      </div>
      <div className="relative h-px w-48 overflow-hidden bg-white/10">
        <div className="loading-sweep absolute inset-y-0 w-1/3 bg-gradient-to-r from-transparent via-gold to-transparent" />
      </div>
      <span className="sr-only">{message}</span>
    </div>
  );
}
