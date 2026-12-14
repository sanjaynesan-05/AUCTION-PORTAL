import { useEffect, useMemo, useState } from 'react';
import { Minus, Plus, Search } from 'lucide-react';
import { isAvailable, isOverseas, MAX_SQUAD_SIZE, type Player, type Team } from '../../store/useAuctionStore';
import { formatMoney } from '../../lib/format';
import { teamStyle } from '../../lib/teamColor';
import {
  BidTicker, Button, EmptyState, Input, LiveDot, Meter, Modal, Money, Pill, PlayerPortrait, RolePill, Segmented, Surface, TeamCrest,
} from '../../components/ui';
import type { TabProps } from './shared';

/** True when focus is in a text field, so single-key shortcuts don't fire while typing. */
const typing = (e: KeyboardEvent) => {
  const el = e.target as HTMLElement | null;
  return !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
};

export default function AuctionDesk({ sync, onError }: TabProps) {
  const {
    players: allPlayers, teams, currentPlayer, currentBid, currentBidder,
    markSold, markUnsold, setCurrentPlayer, getNextBidIncrement, updateBidDisplay,
  } = sync;
  // The auction only deals with the pool; retained players are already in their squads
  const players = useMemo(() => allPlayers.filter((p) => !p.retained), [allPlayers]);

  const [bidAmount, setBidAmount] = useState(0);
  const [query, setQuery] = useState('');
  const [queueFilter, setQueueFilter] = useState<'available' | 'unsold'>('available');
  const [saleOpen, setSaleOpen] = useState(false);
  const [saleTeamId, setSaleTeamId] = useState<string | null>(null);
  const [saleError, setSaleError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [unsoldOpen, setUnsoldOpen] = useState(false);

  const player = currentPlayer;
  const leader = teams.find((t) => t.id === currentBidder);

  // Keep the price on the live bid (team devices bid on their own), and reset it for each new player
  useEffect(() => {
    if (currentBid > 0) setBidAmount(currentBid);
  }, [currentBid, currentBidder]);
  useEffect(() => {
    setBidAmount(currentPlayer ? currentBid || currentPlayer.basePrice : 0);
    // Only when the player changes, not on every bid
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPlayer?.id]);

  const available = players.filter(isAvailable);
  const unsold = players.filter((p) => p.unsold && !p.sold);
  const queue = (queueFilter === 'available' ? available : unsold).filter((p) =>
    `${p.name} ${p.nationality} ${p.setName}`.toLowerCase().includes(query.trim().toLowerCase()),
  );

  // Squad counts for the team grid
  const squads = useMemo(() => {
    const map = new Map<string, Player[]>();
    for (const p of allPlayers) if (p.sold && p.teamId) map.set(p.teamId, [...(map.get(p.teamId) ?? []), p]);
    return map;
  }, [allPlayers]);

  const nextAmount = player ? (currentBid > 0 ? currentBid + getNextBidIncrement(currentBid) : player.basePrice) : 0;
  const quickBids = useMemo(() => {
    if (!player) return [];
    const out: number[] = [];
    let amount = Math.max(player.basePrice, currentBid);
    if (currentBid === 0) out.push(amount);
    while (out.length < 6) {
      amount += getNextBidIncrement(amount);
      out.push(amount);
    }
    return out;
  }, [player, currentBid, getNextBidIncrement]);

  const setPrice = (amount: number) => {
    setBidAmount(amount);
    void updateBidDisplay(amount); // broadcast the price, no team attached
  };
  const raise = () => player && setPrice(nextAmount);
  const lower = () => {
    if (!player || currentBid <= player.basePrice) return;
    setPrice(Math.max(player.basePrice, currentBid - getNextBidIncrement(currentBid - 1)));
  };

  const pick = async (p: Player) => {
    setBidAmount(p.basePrice);
    const result = await setCurrentPlayer(p); // also updates the presenter
    onError(result.success ? null : result.message);
  };

  const openSale = (teamId?: string | null) => {
    if (!player || bidAmount < player.basePrice) return;
    setSaleError(null);
    // Pre-select the team holding the highest bid; the auctioneer can still change it
    setSaleTeamId(teamId ?? currentBidder ?? null);
    setSaleOpen(true);
  };

  const confirmSale = async () => {
    if (!player || !saleTeamId || confirming) return;
    setConfirming(true);
    setSaleError(null);
    const result = await markSold(player.id, saleTeamId, bidAmount);
    setConfirming(false);
    if (!result.success) {
      setSaleError(result.message); // keep the dialog open to fix team or price
      return;
    }
    // The presenter's SOLD moment comes from the backend's PLAYER_SOLD event.
    setSaleOpen(false);
    setSaleTeamId(null);
    // Bring up the next player only after the sale has committed, so it can't race it
    const next = players.find((p) => isAvailable(p) && p.id !== player.id);
    await setCurrentPlayer(next || null);
  };

  const confirmUnsold = async () => {
    if (!player) return;
    setUnsoldOpen(false);
    // The presenter's UNSOLD moment comes from the backend's PLAYER_UNSOLD event
    const result = await markUnsold(player.id);
    onError(result.success ? null : result.message);
  };

  // Keyboard: + / - price, S sell, U unsold; in the sale dialog 1-9/0 pick a team, Enter confirms
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e) || e.ctrlKey || e.metaKey || e.altKey) return;
      if (saleOpen) {
        const idx = e.key === '0' ? 9 : Number(e.key) - 1;
        if (idx >= 0 && idx < teams.length && /^[0-9]$/.test(e.key)) {
          const t = teams[idx];
          if (t.purse >= bidAmount) setSaleTeamId(t.id);
        } else if (e.key === 'Enter') {
          e.preventDefault();
          void confirmSale();
        }
        return;
      }
      if (unsoldOpen) {
        if (e.key === 'Enter') {
          e.preventDefault();
          void confirmUnsold();
        }
        return;
      }
      if (!player) return;
      if (e.key === '+' || e.key === '=') { e.preventDefault(); raise(); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); lower(); }
      else if (e.key.toLowerCase() === 's') { e.preventDefault(); openSale(); }
      else if (e.key.toLowerCase() === 'u') { e.preventDefault(); setUnsoldOpen(true); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  return (
    <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)] 2xl:grid-cols-[320px_minmax(0,1fr)_340px]">
      {/* Queue */}
      <Surface
        padded={false}
        className="flex flex-col lg:sticky lg:top-24 lg:max-h-[calc(100vh-7.5rem)]"
        title="Queue"
        action={
          <Segmented
            value={queueFilter}
            onChange={setQueueFilter}
            options={[
              { value: 'available', label: 'Up next', count: available.length },
              { value: 'unsold', label: 'Unsold', count: unsold.length },
            ]}
          />
        }
      >
        <div className="border-b border-line p-3">
          <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search name, nation, set" leading={<Search className="h-4 w-4" />} />
        </div>
        <ul className="scroll-thin max-h-[420px] flex-1 overflow-y-auto lg:max-h-none">
          {queue.map((p) => {
            const active = p.id === player?.id;
            return (
              <li key={p.id}>
                <button
                  onClick={() => pick(p)}
                  className={`relative flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors duration-snap
                    ${active ? 'bg-gold/[0.08]' : 'hover:bg-white/[0.03]'}`}
                >
                  {active && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-gold" />}
                  <PlayerPortrait name={p.name} image={p.image} className="h-10 w-10 rounded-ctl" initialsClassName="text-sm" />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-sm font-semibold ${active ? 'text-gold' : ''}`}>{p.name}</span>
                    <span className="block truncate text-xs text-lo">{p.setName}</span>
                  </span>
                  <span className="text-right">
                    <Money lakhs={p.basePrice} className="mb-1 block text-xs text-mid" />
                    <RolePill role={p.role} />
                  </span>
                </button>
              </li>
            );
          })}
          {queue.length === 0 && <li className="px-4 py-10 text-center text-sm text-lo">{query ? 'No match' : 'Nobody here'}</li>}
        </ul>
      </Surface>

      {/* Stage control */}
      <section className="min-w-0 space-y-6">
        {!player ? (
          <Surface>
            <EmptyState title="Nobody on stage" body="Pick a player from the queue to put them up for auction. The presenter screen follows." />
          </Surface>
        ) : (
          <>
            <div className="surface overflow-hidden">
              <div className="flex gap-5 p-5">
                <PlayerPortrait name={player.name} image={player.image} className="aspect-[4/5] w-28 rounded-ctl sm:w-36" initialsClassName="text-5xl" />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-3">
                    <p className="eyebrow truncate">Set {player.setNumber} · {player.setName}</p>
                    <LiveDot label="On stage" />
                  </div>
                  <h2 className="display mt-2 break-words text-5xl">{player.name}</h2>
                  <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-mid">
                    <RolePill role={player.role} />
                    <span>{player.nationality}</span>
                    {isOverseas(player) && <Pill>Overseas</Pill>}
                    {player.age && <span className="text-lo">· {player.age} yrs</span>}
                    <span className="text-lo">· Rating {player.points}</span>
                  </div>
                  <p className="mt-3 text-sm text-lo">
                    Base <Money lakhs={player.basePrice} className="text-hi" />
                  </p>
                </div>
              </div>

              {/* The bid */}
              <div className="border-t border-line bg-ink-950/40 p-5">
                <div className="flex flex-wrap items-end justify-between gap-4">
                  <div>
                    <p className="eyebrow">{currentBid > 0 ? 'Current bid' : 'Opening at'}</p>
                    <BidTicker lakhs={bidAmount || player.basePrice} className="display mt-1 text-[5.5rem] text-gold" />
                  </div>
                  <div className={`flex items-center gap-3 rounded-ctl border px-4 py-3 ${leader ? 'border-team/40 bg-team/10' : 'border-line'}`}>
                    {leader ? (
                      <>
                        <TeamCrest logo={leader.logo} shortName={leader.shortName} color={leader.primaryColor || leader.color} className="h-9 w-9 text-xs" />
                        <span>
                          <span className="eyebrow block">Leading</span>
                          <span className="display text-2xl text-team">{leader.shortName}</span>
                        </span>
                      </>
                    ) : (
                      <span className="text-sm text-lo">No paddle up yet</span>
                    )}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2">
                  <Button size="lg" onClick={lower} disabled={currentBid <= player.basePrice} kbd="−" aria-label="Lower price">
                    <Minus className="h-4 w-4" />
                  </Button>
                  <Button variant="primary" size="lg" onClick={raise} icon={<Plus className="h-4 w-4" />} kbd="+" className="min-w-[11rem]">
                    {currentBid > 0 ? `Raise to ${formatMoney(nextAmount)}` : `Open at ${formatMoney(nextAmount)}`}
                  </Button>
                  <Input
                    type="number"
                    value={bidAmount || ''}
                    onChange={(e) => setBidAmount(Number(e.target.value))}
                    // Send the price once typing is done, not on every keystroke
                    onBlur={() => {
                      if (bidAmount >= player.basePrice && bidAmount !== currentBid) void updateBidDisplay(bidAmount);
                    }}
                    onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
                    min={player.basePrice}
                    className="h-12 !w-32 text-center text-lg font-semibold"
                    aria-label="Price in lakhs"
                    title="Type a price in lakhs, then press Enter"
                  />
                  <span className="text-xs text-lo">lakhs</span>
                </div>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {quickBids.map((amount) => (
                    <button
                      key={amount}
                      onClick={() => setPrice(amount)}
                      className={`num h-8 rounded-ctl border px-3 text-xs font-semibold transition-colors duration-snap
                        ${bidAmount === amount ? 'border-gold/50 bg-gold/15 text-gold' : 'border-line text-mid hover:border-white/15 hover:text-hi'}`}
                    >
                      {formatMoney(amount)}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-xs text-lo">
                  Steps: +5 L to ₹1 Cr, +10 L to ₹2 Cr, +20 L to ₹5 Cr, then +25 L.
                </p>
              </div>

              {/* Hammer */}
              <div className="grid grid-cols-[1fr_auto] gap-3 border-t border-line p-5">
                <Button variant="primary" size="xl" onClick={() => openSale()} disabled={bidAmount < player.basePrice} kbd="S">
                  Sold{leader ? ` to ${leader.shortName}` : ''} · {formatMoney(bidAmount || player.basePrice)}
                </Button>
                <Button size="xl" onClick={() => setUnsoldOpen(true)} kbd="U">
                  Unsold
                </Button>
              </div>
            </div>

            <p className="text-center text-xs text-lo">
              Shortcuts: <kbd className="text-mid">+</kbd> / <kbd className="text-mid">−</kbd> price · <kbd className="text-mid">S</kbd> sold ·{' '}
              <kbd className="text-mid">U</kbd> unsold · in the sale dialog <kbd className="text-mid">1</kbd>–<kbd className="text-mid">0</kbd> pick a team,{' '}
              <kbd className="text-mid">Enter</kbd> confirms
            </p>
          </>
        )}
      </section>

      {/* Teams */}
      <Surface
        padded={false}
        title="Teams"
        action={<span className="text-2xs text-lo">Click to sell</span>}
        className="lg:col-start-2 2xl:sticky 2xl:top-24 2xl:col-start-auto 2xl:self-start"
      >
        <ul className="grid sm:grid-cols-2 2xl:grid-cols-1">
          {teams.map((t, i) => (
            <TeamRow
              key={t.id}
              team={t}
              index={i}
              squad={squads.get(t.id) ?? []}
              leading={t.id === currentBidder}
              price={bidAmount}
              canSell={!!player && bidAmount >= player.basePrice}
              onSell={() => openSale(t.id)}
            />
          ))}
        </ul>
      </Surface>

      {/* Sale confirmation */}
      <Modal
        open={saleOpen && !!player}
        onClose={() => setSaleOpen(false)}
        title="Confirm sale"
        width="max-w-xl"
        footer={
          <>
            <Button onClick={() => setSaleOpen(false)}>Cancel</Button>
            <Button variant="primary" onClick={confirmSale} disabled={!saleTeamId || confirming} kbd="↵">
              {confirming ? 'Selling…' : 'Confirm sale'}
            </Button>
          </>
        }
      >
        {player && (
          <div className="space-y-5">
            <div className="flex items-center gap-4">
              <PlayerPortrait name={player.name} image={player.image} className="h-16 w-16 rounded-ctl" initialsClassName="text-xl" />
              <div className="min-w-0 flex-1">
                <p className="display truncate text-3xl">{player.name}</p>
                <p className="text-sm text-lo">{player.role} · {player.nationality}</p>
              </div>
              <Money lakhs={bidAmount} className="display text-5xl text-gold" />
            </div>
            <div>
              <p className="eyebrow mb-2">Winning team</p>
              <div className="grid grid-cols-5 gap-2">
                {teams.map((t, i) => {
                  const cannot = t.purse < bidAmount;
                  const chosen = saleTeamId === t.id;
                  return (
                    <button
                      key={t.id}
                      style={teamStyle(t.primaryColor || t.color)}
                      onClick={() => setSaleTeamId(t.id)}
                      disabled={cannot}
                      title={cannot ? `Not enough purse: has ${formatMoney(t.purse)}` : t.name}
                      className={`relative flex flex-col items-center gap-1 rounded-ctl border p-2 transition-colors duration-snap disabled:cursor-not-allowed disabled:opacity-30
                        ${chosen ? 'border-team bg-team/15' : 'border-line hover:border-white/20'}`}
                    >
                      <span className="num absolute left-1.5 top-1 text-2xs text-lo">{(i + 1) % 10}</span>
                      <TeamCrest logo={t.logo} shortName={t.shortName} color={t.primaryColor || t.color} className="h-9 w-9 text-[10px]" />
                      <span className={`text-xs font-bold ${chosen ? 'text-team' : ''}`}>{t.shortName}</span>
                      <Money lakhs={t.purse} className="text-2xs text-lo" />
                    </button>
                  );
                })}
              </div>
            </div>
            {saleError && <p className="text-sm font-semibold text-live">{saleError}</p>}
          </div>
        )}
      </Modal>

      {/* Unsold confirmation */}
      <Modal
        open={unsoldOpen && !!player}
        onClose={() => setUnsoldOpen(false)}
        title="Mark unsold?"
        width="max-w-md"
        footer={
          <>
            <Button onClick={() => setUnsoldOpen(false)}>Cancel</Button>
            <Button variant="danger" onClick={confirmUnsold} kbd="↵">Mark unsold</Button>
          </>
        }
      >
        <p className="text-sm text-mid">
          {player?.name} goes back to the pool as unsold. You can bring them back later from the Unsold list.
        </p>
      </Modal>
    </div>
  );
}

function TeamRow({ team, index, squad, leading, price, canSell, onSell }: {
  team: Team; index: number; squad: Player[]; leading: boolean; price: number; canSell: boolean; onSell: () => void;
}) {
  const color = team.primaryColor || team.color;
  const affordable = team.purse >= price;
  const overseas = squad.filter(isOverseas).length;
  return (
    <li style={teamStyle(color)} className="border-b border-line">
      <button
        onClick={onSell}
        disabled={!canSell || !affordable}
        title={!affordable ? `Not enough purse for ${formatMoney(price)}` : `Sell to ${team.name}`}
        className={`relative flex w-full items-center gap-3 px-4 py-3 text-left transition-colors duration-snap enabled:hover:bg-white/[0.03] disabled:cursor-default
          ${leading ? 'bg-team/10' : ''} ${!affordable && canSell ? 'opacity-40' : ''}`}
      >
        {leading && <span className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-team" />}
        <span className="num w-3 text-2xs text-lo">{(index + 1) % 10}</span>
        <TeamCrest logo={team.logo} shortName={team.shortName} color={color} className="h-8 w-8 text-[10px]" />
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline justify-between gap-2">
            <span className={`text-sm font-bold ${leading ? 'text-team' : ''}`}>{team.shortName}</span>
            <Money lakhs={team.purse} className="text-sm font-semibold" />
          </span>
          <Meter value={team.startingPurse ? team.purse / team.startingPurse : 0} tone="team" className="mt-1.5" />
          <span className="mt-1 flex justify-between text-2xs text-lo">
            <span>{squad.length}/{MAX_SQUAD_SIZE} squad</span>
            <span>{overseas} OS</span>
          </span>
        </span>
      </button>
    </li>
  );
}
