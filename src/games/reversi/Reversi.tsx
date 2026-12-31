import {useMemo} from 'react';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useComputerMove} from '../../hooks/useComputerMove';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {LearningTip} from '../../learning/Learning';
import {Board} from './Board';
import type {Question} from './computer.worker';
import {cellName, choose, describe, lastMove, legal, play, start, type Level, type State} from './engine';

function tip(s: State) {
  if (s.winner !== null) return 'Start another game and practice controlling corners.';
  if (s.turn !== 1) return null;
  const moves = legal(s.board, 1);
  const corner = moves.find(at => [0, 7, 56, 63].includes(at));
  return `Try ${cellName(corner ?? moves[0])}. ` + (corner === undefined ? 'This sandwiches opposing discs along at least one line.' : 'Corners cannot be flipped once occupied.');
}

export function Reversi({onBack}: {onBack: () => void}) {
  const [s, set] = usePersistentState<State>('arcade:reversi:v1', start);
  const [level] = useProfileState<Level>('arcade:reversi:level', 'medium');
  const focus = useBoardFocus(19);
  const move = lastMove(s), over = s.winner !== null, thinking = !over && s.turn === -1;
  const question = useMemo<Question | null>(() => thinking ? {board: s.board, level} : null, [thinking, s.board, level]);
  useComputerMove(question, 420, () => new Worker(new URL('./computer.worker.ts', import.meta.url), {type: 'module'}),
    ({board, level}) => choose(board, level === 'hard' ? 'medium' : level), at => set(play(s, at)));

  return <main className="arc-game"><LearningTip tip={() => tip(s)} />
    {thinking && <span aria-hidden="true"><Thinking /></span>}
    <Board board={s.board} turn={s.turn} last={move?.at} flipped={move?.flipped} focus={focus} canPlay={!over && !thinking}
      play={at => set(play(s, at))} players={['You', 'Computer']} discs={['your disc', 'computer disc']} />
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{describe(s)}</div>
    <GameAction inProgress={s.board.filter(Boolean).length > 4} result={over ? s.winner === 1 ? 'You win!' : s.winner ? 'Computer wins' : 'Draw' : null}
      victory={s.winner === 1} className="play arc-action" onClick={() => {set(start(s.record)); focus.restart();}}>New game</GameAction>
    <div className="arc-score">Wins {s.record[0]} · Losses {s.record[1]}</div>
  </main>;
}
