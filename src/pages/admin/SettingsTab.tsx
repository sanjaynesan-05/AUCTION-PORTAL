import { useState } from 'react';
import type { AuctionMode } from '../../store/useAuctionStore';
import { Button, Field, Input, Modal, Pill, Surface } from '../../components/ui';
import type { TabProps } from './shared';

const MODES: { mode: AuctionMode; title: string; text: string }[] = [
  { mode: 'MINI', title: '2027 Mini Auction', text: 'Real retained squads and remaining purses. 167 players go under the hammer.' },
  { mode: 'MEGA', title: 'Mega Auction', text: 'Fresh start: all 351 players (retained stars too) in the pool, ₹130 Cr and an empty squad for every team.' },
];

const CONFIRM_WORD = 'RESET';

export default function SettingsTab({ sync, onError }: TabProps) {
  const { mode, resetAuction } = sync;
  const [target, setTarget] = useState<AuctionMode | null>(null);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);

  const ask = (m: AuctionMode) => {
    setTarget(m);
    setTyped('');
  };

  const run = async () => {
    if (!target || typed.trim().toUpperCase() !== CONFIRM_WORD) return;
    setBusy(true);
    const result = await resetAuction(target);
    setBusy(false);
    onError(result.success ? null : result.message);
    if (result.success) setTarget(null);
  };

  return (
    <div className="max-w-4xl space-y-6">
      <Surface title="Auction mode">
        <p className="text-sm text-mid">
          Running now: <span className="font-semibold text-gold">{mode === 'MEGA' ? 'Mega auction (fresh squads)' : '2027 mini auction (real retentions)'}</span>
        </p>
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {MODES.map(({ mode: m, title, text }) => (
            <div key={m} className={`rounded-card border p-5 ${mode === m ? 'border-gold/40 bg-gold/[0.05]' : 'border-line'}`}>
              <div className="flex items-center justify-between gap-2">
                <p className="display text-2xl">{title}</p>
                {mode === m && <Pill tone="gold">Current</Pill>}
              </div>
              <p className="mt-2 text-sm text-mid">{text}</p>
              <Button className="mt-4" onClick={() => ask(m)}>Start new {m === 'MEGA' ? 'mega' : 'mini'} auction</Button>
            </div>
          ))}
        </div>
      </Surface>

      <section className="rounded-card border border-live/30 p-5">
        <p className="eyebrow text-live">Danger zone</p>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="font-semibold">Restart the current auction</p>
            <p className="text-sm text-mid">Clears every sale and bid, and keeps the {mode === 'MEGA' ? 'mega' : 'mini'} mode.</p>
          </div>
          <Button variant="danger" onClick={() => ask(mode)}>Restart auction</Button>
        </div>
      </section>

      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        title={target === mode ? 'Restart auction?' : `Start a ${target === 'MEGA' ? 'mega' : 'mini'} auction?`}
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setTarget(null)}>Cancel</Button>
            <Button variant="danger" onClick={run} disabled={busy || typed.trim().toUpperCase() !== CONFIRM_WORD}>
              {busy ? 'Resetting…' : 'Reset auction'}
            </Button>
          </>
        }
      >
        <div className="space-y-4 text-sm text-mid">
          <p>
            {target === 'MEGA'
              ? 'Every player, retained ones too, goes into the pool. Every team gets ₹130 Cr and an empty squad.'
              : 'Teams get their real retained squads and remaining purses.'}{' '}
            <span className="font-semibold text-hi">All current sales and bids are cleared. This can't be undone.</span>
          </p>
          <Field label={`Type ${CONFIRM_WORD} to confirm`}>
            <Input value={typed} onChange={(e) => setTyped(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && run()} autoFocus />
          </Field>
        </div>
      </Modal>
    </div>
  );
}
