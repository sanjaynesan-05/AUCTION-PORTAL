import { useMemo, useState } from 'react';
import { Meter, Modal, Money, PlayerPortrait, RolePill, TeamCrest } from '../ui';
import { teamStyle } from '../../lib/teamColor';
import { isOverseas, MAX_SQUAD_SIZE, type Player, type Team } from '../../store/useAuctionStore';

interface PurseRailProps {
  teams: Team[];
  players: Player[];
  leaderId?: string | null;
}

/** Bottom strip: every team's purse at a glance. Tap a team to open its squad. */
export function PurseRail({ teams, players, leaderId }: PurseRailProps) {
  const [openId, setOpenId] = useState<string | null>(null);
  const squads = useMemo(() => {
    const map = new Map<string, Player[]>();
    for (const p of players) {
      if (p.sold && p.teamId) map.set(p.teamId, [...(map.get(p.teamId) ?? []), p]);
    }
    return map;
  }, [players]);
  const open = teams.find((t) => t.id === openId);
  const squad = open ? squads.get(open.id) ?? [] : [];

  return (
    <>
      <nav className="border-t border-line bg-ink-950/85 backdrop-blur-md">
        <ul className="scroll-thin mx-auto flex max-w-[1800px] overflow-x-auto">
          {teams.map((t) => {
            const lead = t.id === leaderId;
            const count = squads.get(t.id)?.length ?? t.playersCount ?? 0;
            return (
              <li key={t.id} className="min-w-[11rem] flex-1" style={teamStyle(t.primaryColor || t.color)}>
                <button
                  onClick={() => setOpenId(t.id)}
                  className={`relative flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors duration-snap hover:bg-white/[0.04]
                    ${lead ? 'bg-team/15' : ''}`}
                >
                  {lead && <span className="absolute inset-x-0 top-0 h-0.5 bg-team" />}
                  <TeamCrest logo={t.logo} shortName={t.shortName} color={t.primaryColor || t.color} className="h-10 w-10 text-xs" />
                  <span className="min-w-0">
                    <span className={`block text-sm font-bold tracking-wide ${lead ? 'text-team' : 'text-mid'}`}>{t.shortName}</span>
                    <Money lakhs={t.purse} className="block text-xl font-semibold text-hi" unitClassName="ml-1 text-[0.65em] text-mid" />
                  </span>
                  <span className="num ml-auto text-xs text-lo" title="Squad size">{count}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <Modal
        open={!!open}
        onClose={() => setOpenId(null)}
        variant="drawer"
        width="max-w-md"
        title={
          open && (
            <span className="flex items-center gap-3">
              <TeamCrest logo={open.logo} shortName={open.shortName} color={open.primaryColor || open.color} className="h-9 w-9 text-xs" />
              {open.name}
            </span>
          )
        }
      >
        {open && (
          <div style={teamStyle(open.primaryColor || open.color)} className="space-y-6">
            <div className="grid grid-cols-3 gap-3">
              <div><p className="eyebrow">Purse left</p><Money lakhs={open.purse} className="display mt-1 block text-3xl text-gold" /></div>
              <div><p className="eyebrow">Squad</p><p className="display num mt-1 text-3xl">{squad.length}<span className="text-lg text-lo">/{MAX_SQUAD_SIZE}</span></p></div>
              <div><p className="eyebrow">Overseas</p><p className="display num mt-1 text-3xl">{squad.filter(isOverseas).length}</p></div>
            </div>
            <Meter value={open.startingPurse ? open.purse / open.startingPurse : 0} tone="team" />
            <ul className="divide-y divide-line">
              {[...squad]
                .sort((a, b) => Number(b.retained) - Number(a.retained) || (b.price ?? 0) - (a.price ?? 0))
                .map((p) => (
                  <li key={p.id} className="flex items-center gap-3 py-2.5">
                    <PlayerPortrait name={p.name} image={p.image} className="h-10 w-10 rounded-ctl" initialsClassName="text-sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{p.name}</p>
                      <p className="text-xs text-lo">{p.nationality}</p>
                    </div>
                    <RolePill role={p.role} />
                    <span className="w-20 text-right text-sm">
                      {p.retained ? <span className="text-xs text-lo">Retained</span> : <Money lakhs={p.price} className="text-gold" />}
                    </span>
                  </li>
                ))}
              {squad.length === 0 && <li className="py-8 text-center text-sm text-lo">No players yet</li>}
            </ul>
          </div>
        )}
      </Modal>
    </>
  );
}
