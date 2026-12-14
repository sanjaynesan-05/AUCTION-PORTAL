import { useCallback, useState } from 'react';
import SimSetup from '../components/sim/SimSetup';
import SimRoom from '../components/sim/SimRoom';
import SimResults from '../components/sim/SimResults';
import { AuctionGame } from '../sim/engine';
import { SIM_DATA } from '../sim/data';
import type { GameConfig } from '../sim/types';
import { sfx } from '../sim/sound';

type Screen = 'setup' | 'room' | 'results';

/** Single-player auction against nine computer teams. Runs entirely in the browser. */
export default function Simulator() {
  const [screen, setScreen] = useState<Screen>('setup');
  const [game, setGame] = useState<AuctionGame | null>(null);

  const start = useCallback((config: GameConfig) => {
    sfx.unlock(); // this click is what lets the browser play sound
    setGame(new AuctionGame(SIM_DATA, config));
    setScreen('room');
  }, []);

  const finish = useCallback(() => setScreen('results'), []);

  // SimRoom asks first (and pauses the game while it asks)
  const quit = useCallback(() => setScreen('setup'), []);

  if (screen === 'room' && game) return <SimRoom game={game} onFinish={finish} onQuit={quit} />;
  if (screen === 'results' && game) {
    return (
      <SimResults
        game={game}
        onPlayAgain={() => start({ ...game.config, seed: Math.floor(Math.random() * 2 ** 31) })}
        onSetup={() => setScreen('setup')}
      />
    );
  }
  return <SimSetup initial={game?.config} onStart={start} />;
}
