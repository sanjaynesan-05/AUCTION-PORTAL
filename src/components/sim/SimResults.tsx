import { Fragment, useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { ChevronDown, RotateCcw, Settings2 } from 'lucide-react';
import { sfx } from '../../sim/sound';
import type { AuctionGame } from '../../sim/engine';
import { rawValue } from '../../sim/ai';
import { formatLakhs } from '../../sim/rules';
import { DIFFICULTY_INFO, getBest, MODE_INFO, saveBest, type BestScore } from '../../sim/data';
import { Button, Pill, Surface, TeamCrest } from '../ui';
import { teamStyle } from '../../lib/teamColor';

interface Props {
  game: AuctionGame;
  onPlayAgain: () => void;
  onSetup: () => void;
}

export default function SimResults({ game, onPlayAgain, onSetup }: Props) {
  const { config } = game;
  const scores = useMemo(() => game.scores(), [game]);
  const rank = scores.findIndex(s => s.code === config.userTeam) + 1;
  const mine = scores[rank - 1];
  const [expanded, setExpanded] = useState<string | null>(config.userTeam);

  const record = recordFor(game, mine.total, rank);

  // Finale sound once per game
  useEffect(() => {
    if (celebrated.has(game)) return;
    celebrated.add(game);
    sfx.finale(rank <= 3);
  }, [game, rank]);

  const sales = game.results.filter(r => r.team && r.price !== null);
  const fair = (rating: number) => rawValue(rating) * game.marketFactor;
  const steals = [...sales]
    .map(r => ({ r, gain: fair(r.lot.player.rating) - r.price! }))
    .sort((a, b) => b.gain - a.gain)
    .slice(0, 5);
  const biggest = [...sales].sort((a, b) => b.price! - a.price!).slice(0, 5);
  const myBuys = sales.filter(r => r.team === config.userTeam);

  const headline =
    rank === 1 ? 'Top of the table' : rank <= 3 ? 'On the podium' : rank <= 6 ? 'Mid-table squad' : 'Tough auction';

  return (
    <div className="stage grain min-h-screen px-4 py-10 sm:px-8" style={teamStyle(game.user.info.color)}>
      <div className="relative z-10 mx-auto max-w-6xl">
        {/* Result */}
        <div className="flex flex-col gap-8 md:flex-row md:items-end md:justify-between">
          <div className="flex items-end gap-6">
            <motion.p
              initial={{ scale: 1.4, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 20 }}
              className={`display text-[clamp(7rem,16vw,12rem)] leading-[0.75] ${rank <= 3 ? 'text-gold' : 'text-hi'}`}
            >
              #{rank}
            </motion.p>
            <div className="pb-2">
              <p className="eyebrow text-mid">
                {MODE_INFO[config.mode].title} · {DIFFICULTY_INFO[config.difficulty].title}
              </p>
              <h1 className="display mt-1 text-5xl text-hi">{headline}</h1>
              <p className="mt-2 text-sm text-mid">
                <span className="font-bold text-team">{config.userTeam}</span> finished #{rank} of 10 with{' '}
                <span className="num font-bold text-hi">{mine.total}</span> points
              </p>
              <p className="mt-1 text-xs text-gold">
                {record.isNew
                  ? record.previous
                    ? `New best (was ${record.previous.score})`
                    : 'First result saved for this team and difficulty'
                  : `Your best here is ${record.previous?.score}`}
              </p>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="primary" size="lg" icon={<RotateCcw className="h-4 w-4" />} onClick={onPlayAgain}>
              Play again
            </Button>
            <Button size="lg" variant="ghost" icon={<Settings2 className="h-4 w-4" />} onClick={onSetup}>
              Change setup
            </Button>
          </div>
        </div>

        {/* Table */}
        <Surface padded={false} className="mt-10 overflow-hidden">
          <table className="w-full text-sm">
            <thead className="border-b border-line">
              <tr className="text-left">
                {[
                  ['#', ''],
                  ['Team', ''],
                  ['Best XI', 'text-right'],
                  ['Bench', 'hidden text-right sm:table-cell'],
                  ['Value', 'hidden text-right sm:table-cell'],
                  ['Penalty', 'hidden text-right md:table-cell'],
                  ['Squad', 'hidden text-right md:table-cell'],
                  ['Spent', 'hidden text-right md:table-cell'],
                  ['Total', 'text-right'],
                ].map(([h, cls]) => (
                  <th key={h} className={`eyebrow px-4 py-3 font-semibold ${cls}`}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {scores.map((s, i) => {
                const team = game.team(s.code);
                const open = expanded === s.code;
                return (
                  <Fragment key={s.code}>
                    <tr
                      onClick={() => setExpanded(open ? null : s.code)}
                      style={teamStyle(team.info.color)}
                      className={`cursor-pointer border-t border-line transition-colors hover:bg-white/[0.03] ${team.isUser ? 'bg-gold/[0.06]' : ''}`}
                    >
                      <td className={`num px-4 py-3 font-bold ${i < 3 ? 'text-gold' : 'text-lo'}`}>{i + 1}</td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-2.5">
                          <TeamCrest logo={team.info.logo} shortName={s.code} color={team.info.color} className="h-7 w-7" />
                          <b className="text-hi">{s.code}</b>
                          <span className="hidden truncate whitespace-nowrap text-lo sm:inline">{team.info.name}</span>
                          {team.isUser && <Pill tone="gold">You</Pill>}
                          <ChevronDown className={`h-3.5 w-3.5 text-lo transition-transform ${open ? 'rotate-180' : ''}`} />
                        </span>
                      </td>
                      <td className="num px-4 py-3 text-right text-mid">{s.xiScore}</td>
                      <td className="num hidden px-4 py-3 text-right text-mid sm:table-cell">{s.depthScore}</td>
                      <td className={`num hidden px-4 py-3 text-right sm:table-cell ${s.valueScore >= 0 ? 'text-emerald-300' : 'text-live'}`}>
                        {s.valueScore >= 0 ? '+' : ''}{s.valueScore}
                      </td>
                      <td className="num hidden px-4 py-3 text-right text-live md:table-cell">{s.penalty ? `−${s.penalty}` : <span className="text-lo">—</span>}</td>
                      <td className="num hidden px-4 py-3 text-right text-mid md:table-cell">{team.squad.length}</td>
                      <td className="num hidden whitespace-nowrap px-4 py-3 text-right text-mid md:table-cell">{formatLakhs(s.spent)}</td>
                      <td className="display px-4 py-3 text-right text-2xl text-hi">{s.total}</td>
                    </tr>
                    {open && (
                      <tr className="bg-black/20">
                        <td colSpan={9} className="px-4 py-4">
                          <p className="eyebrow mb-2">Best XI</p>
                          <div className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                            {s.xi.map(e => (
                              <div key={e.player.id} className="flex justify-between rounded-ctl border border-line bg-white/[0.03] px-3 py-1.5">
                                <span className="truncate text-hi">
                                  {e.player.name}
                                  {e.player.overseas && <span className="ml-1.5 text-2xs text-lo">OS</span>}
                                  <span className="ml-1.5 text-xs text-lo">{e.player.role}</span>
                                </span>
                                <span className="num ml-2 whitespace-nowrap text-mid">
                                  {e.player.rating} · {e.price === null ? 'Ret.' : formatLakhs(e.price)}
                                </span>
                              </div>
                            ))}
                          </div>
                          <p className="mt-2 text-xs text-lo">
                            Bench: {team.squad.filter(e => !s.xi.includes(e)).map(e => e.player.name).join(', ') || '—'}
                          </p>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </Surface>
        <p className="mb-8 mt-3 text-xs text-lo">
          Total = best XI (1+ keeper, max 4 overseas, 5+ bowling and batting options; stars count extra) + best 7 on the bench × 0.3 + value
          for money − penalties (short squad, no keeper). Click a team to see its XI.
        </p>

        <div className="grid gap-5 md:grid-cols-3">
          <ListCard title="Steals of the auction">
            {steals.map(({ r, gain }) => (
              <li key={r.lot.player.id} className="flex justify-between gap-2">
                <span className="truncate text-hi">{r.lot.player.name} <span className="text-lo">{r.team}</span></span>
                <span className="num whitespace-nowrap text-emerald-300">
                  {formatLakhs(r.price!)} · saved {formatLakhs(Math.round(gain / 5) * 5)}
                </span>
              </li>
            ))}
          </ListCard>
          <ListCard title="Biggest buys">
            {biggest.map(r => (
              <li key={r.lot.player.id} className="flex justify-between gap-2">
                <span className="truncate text-hi">{r.lot.player.name} <span className="text-lo">{r.team}</span></span>
                <span className="num whitespace-nowrap text-gold">{formatLakhs(r.price!)}</span>
              </li>
            ))}
          </ListCard>
          <ListCard title={`Your buys (${myBuys.length})`}>
            {myBuys.length === 0 && <li className="text-lo">You didn’t buy anyone.</li>}
            {myBuys.map(r => (
              <li key={r.lot.player.id} className="flex justify-between gap-2">
                <span className="truncate text-hi">{r.lot.player.name} <span className="num text-lo">{r.lot.player.rating}</span></span>
                <span className={`num whitespace-nowrap ${r.price! <= fair(r.lot.player.rating) ? 'text-emerald-300' : 'text-gold-deep'}`}>
                  {formatLakhs(r.price!)}
                </span>
              </li>
            ))}
          </ListCard>
        </div>
      </div>
    </div>
  );
}

// Save each finished game's score exactly once, however often the screen renders
const celebrated = new WeakSet<AuctionGame>();
const records = new WeakMap<AuctionGame, { previous: BestScore | null; isNew: boolean }>();
function recordFor(game: AuctionGame, score: number, rank: number) {
  let record = records.get(game);
  if (!record) {
    const { mode, length, difficulty, userTeam } = game.config;
    const previous = getBest(mode, length, difficulty, userTeam);
    record = { previous, isNew: saveBest(mode, length, difficulty, userTeam, score, rank) };
    records.set(game, record);
  }
  return record;
}

function ListCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Surface title={title}>
      <ul className="scroll-thin max-h-72 space-y-1.5 overflow-y-auto text-sm">{children}</ul>
    </Surface>
  );
}
