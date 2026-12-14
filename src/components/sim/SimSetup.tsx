import { useMemo, useState } from 'react';
import { ArrowLeft, Play } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { Difficulty, GameConfig, SimLength, SimMode, Speed } from '../../sim/types';
import { DIFFICULTY_INFO, getBest, LENGTH_INFO, MODE_INFO, SIM_DATA } from '../../sim/data';
import { formatLakhs, MEGA_PURSE } from '../../sim/rules';
import { Button, TeamCrest } from '../ui';
import { teamStyle } from '../../lib/teamColor';

interface Props {
  initial?: Omit<GameConfig, 'seed'>;
  onStart: (config: GameConfig) => void;
}

function Section({ n, title, children }: { n: number; title: string; children: React.ReactNode }) {
  return (
    <section className="border-t border-line py-7">
      <h2 className="mb-4 flex items-baseline gap-3">
        <span className="num text-sm font-bold text-gold">0{n}</span>
        <span className="display text-3xl text-hi">{title}</span>
      </h2>
      {children}
    </section>
  );
}

/** A selectable card: gold edge when picked, quiet otherwise. */
function Choice({ selected, onClick, children, className = '' }: { selected: boolean; onClick: () => void; children: React.ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`rounded-card border p-4 text-left transition-colors ${
        selected ? 'border-gold/60 bg-gold/[0.08]' : 'border-line bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.05]'
      } ${className}`}
    >
      {children}
    </button>
  );
}

export default function SimSetup({ initial, onStart }: Props) {
  const [mode, setMode] = useState<SimMode>(initial?.mode ?? 'MINI');
  const [userTeam, setUserTeam] = useState<string>(initial?.userTeam ?? 'CSK');
  const [difficulty, setDifficulty] = useState<Difficulty>(initial?.difficulty ?? 'MEDIUM');
  const [length, setLength] = useState<SimLength>(initial?.length ?? 'QUICK');
  const [speed, setSpeed] = useState<Speed>(initial?.speed ?? 'NORMAL');

  const retainedCount = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of SIM_DATA.players) if (p.retainedBy) counts[p.retainedBy] = (counts[p.retainedBy] ?? 0) + 1;
    return counts;
  }, []);

  const best = getBest(mode, length, difficulty, userTeam);
  const team = SIM_DATA.teams.find(t => t.code === userTeam);

  return (
    <div className="stage grain min-h-screen px-4 pb-32 pt-8 sm:px-8" style={teamStyle(team?.color)}>
      <div className="relative z-10 mx-auto max-w-5xl">
        <div className="flex items-center justify-between">
          <Link to="/login" className="inline-flex items-center gap-1.5 text-xs text-lo transition-colors hover:text-hi">
            <ArrowLeft className="h-3.5 w-3.5" /> Back
          </Link>
          <span className="text-2xs text-lo">Runs in your browser · nothing is saved to the auction database</span>
        </div>

        <div className="py-10">
          <p className="eyebrow text-gold">Solo · 9 computer teams</p>
          <h1 className="display mt-2 text-[clamp(3.5rem,9vw,6.5rem)] leading-[0.82] text-hi">Auction simulator</h1>
          <p className="mt-4 max-w-xl text-mid">Run one franchise against nine computer teams and build the strongest squad.</p>
        </div>

        <Section n={1} title="Choose the auction">
          <div className="grid gap-3 md:grid-cols-2">
            {(['MINI', 'MEGA'] as SimMode[]).map(m => (
              <Choice key={m} selected={mode === m} onClick={() => setMode(m)} className="p-5">
                <p className="display text-2xl text-hi">{MODE_INFO[m].title}</p>
                <p className="mt-1 text-sm text-mid">{MODE_INFO[m].text}</p>
              </Choice>
            ))}
          </div>
        </Section>

        <Section n={2} title="Pick your team">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
            {SIM_DATA.teams.map(t => {
              const selected = userTeam === t.code;
              return (
                <button
                  key={t.code}
                  type="button"
                  onClick={() => setUserTeam(t.code)}
                  aria-pressed={selected}
                  style={teamStyle(t.color)}
                  className={`flex flex-col items-center gap-2 rounded-card border p-3 transition-colors ${
                    selected ? 'border-team/70 bg-team/15' : 'border-line bg-white/[0.03] hover:border-white/15 hover:bg-white/[0.05]'
                  }`}
                >
                  <TeamCrest logo={t.logo} shortName={t.code} color={t.color} className="h-12 w-12" />
                  <span className="font-bold text-hi">{t.code}</span>
                  <span className="num text-center text-2xs leading-tight text-lo">
                    {mode === 'MINI'
                      ? `${formatLakhs(t.miniPurse)} · ${retainedCount[t.code] ?? 0} kept`
                      : `${formatLakhs(MEGA_PURSE)} · empty squad`}
                  </span>
                </button>
              );
            })}
          </div>
        </Section>

        <Section n={3} title="Difficulty">
          <div className="grid gap-3 md:grid-cols-3">
            {(['EASY', 'MEDIUM', 'HARD'] as Difficulty[]).map(d => (
              <Choice key={d} selected={difficulty === d} onClick={() => setDifficulty(d)}>
                <p className="display text-2xl text-hi">{DIFFICULTY_INFO[d].title}</p>
                <p className="mt-1 text-sm text-mid">{DIFFICULTY_INFO[d].text}</p>
              </Choice>
            ))}
          </div>
        </Section>

        <Section n={4} title="Length and pace">
          <div className="grid gap-6 md:grid-cols-2">
            <div>
              <p className="eyebrow mb-2">Length</p>
              <div className="grid grid-cols-2 gap-2">
                {(['QUICK', 'FULL'] as SimLength[]).map(l => (
                  <Choice key={l} selected={length === l} onClick={() => setLength(l)} className="p-3">
                    <p className="font-bold text-hi">{LENGTH_INFO[mode][l].title}</p>
                    <p className="text-xs text-lo">{LENGTH_INFO[mode][l].text}</p>
                  </Choice>
                ))}
              </div>
            </div>
            <div>
              <p className="eyebrow mb-2">Auctioneer pace</p>
              <div className="grid grid-cols-2 gap-2">
                {([['NORMAL', 'Normal', '8 s to open, 6 s after a bid'], ['FAST', 'Fast', '4.5 s to open, 3.5 s after a bid']] as [Speed, string, string][]).map(([s, title, text]) => (
                  <Choice key={s} selected={speed === s} onClick={() => setSpeed(s)} className="p-3">
                    <p className="font-bold text-hi">{title}</p>
                    <p className="text-xs text-lo">{text}</p>
                  </Choice>
                ))}
              </div>
            </div>
          </div>
        </Section>
      </div>

      {/* Start bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-white/10 bg-ink-950/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl flex-col items-center justify-between gap-3 px-4 py-4 sm:flex-row sm:px-8">
          <div className="space-y-0.5 text-xs text-mid">
            <p>
              Squads {mode === 'MEGA' && length === 'QUICK' ? 12 : 18}–25 players, max 8 overseas. Unsold players come back once at the end.
            </p>
            <p className="text-lo">
              {best
                ? <>Your best here: <span className="num font-bold text-gold">{best.score}</span> points (finished #{best.rank})</>
                : 'Score: best XI (stars count extra) + bench depth + value for money.'}
            </p>
          </div>
          <Button
            variant="primary"
            size="lg"
            icon={<Play className="h-4 w-4" />}
            onClick={() => onStart({ mode, userTeam, difficulty, length, speed, seed: Math.floor(Math.random() * 2 ** 31) })}
          >
            Start as {userTeam}
          </Button>
        </div>
      </div>
    </div>
  );
}
