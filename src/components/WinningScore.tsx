import {GameSetupChoice} from '../settings/GameSettings';
import {useConfirm} from './confirm';

/** The Winning score of a solo game, in the game menu. A change keeps the game unless a score has already reached the new target. */
export function WinningScore({targets, target, scores, change, restart}: {
  targets: readonly number[]; target: number; scores: readonly number[]; change: (target: number) => void; restart: (target: number) => void;
}) {
  const ask = useConfirm();
  async function choose(next: number) {
    if (Math.max(...scores) < next) change(next);
    else if (await ask(`Start a new game to ${next} points? A score has already reached ${next}, so the current scores will be lost.`, 'New game')) restart(next);
  }
  return <GameSetupChoice label="Winning score" value={target} options={targets.map(value => ({value, label: `${value} points`}))} onChange={choose} />;
}
