import {useEffect, useState, type ReactNode} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useLastPlacement} from '../../hooks/useLastPlacement';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {connectFourTip} from '../../learning/hints';
import {LearningTip} from '../../learning/Learning';
import {Board, fullColumn} from './Board';
import type {Question} from './computer.worker';
import {aiColumn, drop, initial, winner, type Grid, type Level} from './engine';

export function ConnectFour({onBack}: {onBack: () => void}) {
  const [board, setBoard] = usePersistentState<Grid>('arcade:connectfour:board', initial);
  const [record, setRecord] = useProfileState('arcade:connectfour:record', {wins: 0, losses: 0, draws: 0});
  const [level] = useProfileState<Level>('arcade:connectfour:level', 'medium');
  const [note, setNote] = useState<ReactNode>(null);
  const last = useLastPlacement(board.flat(), 'connect-four');
  const focus = useBoardFocus(3);
  const result = winner(board);
  const discs = (player: number) => board.flat().filter(cell => cell === player).length;
  const thinking = !result && discs(1) > discs(2);

  function play(from: Grid, column: number, player: 1 | 2) {
    const next = drop(from, column, player);
    if (!next) return;
    setBoard(next);
    const end = winner(next);
    if (!end) return;
    const kind = end === 1 ? 'wins' : end === 2 ? 'losses' : 'draws';
    setRecord(old => ({...old, [kind]: old[kind] + 1}));
  }

  useEffect(() => setNote(null), [board]);
  useEffect(() => {
    if (!thinking) return;
    // The computer thinks in a worker during the pause. A new round ends this effect, so a late answer is never played.
    let worker: Worker | undefined, answer: number | undefined, ready = false;
    const go = () => {if (ready && answer !== undefined) play(board, answer, 2);};
    // Medium is quick enough to stand in when the worker cannot run.
    const local = () => {worker = undefined; answer = aiColumn(board, level === 'hard' ? 'medium' : level); go();};
    const timer = setTimeout(() => {ready = true; go();}, computerDelay(330));
    try {
      worker = new Worker(new URL('./computer.worker.ts', import.meta.url), {type: 'module'});
      worker.onmessage = event => {answer = event.data; go();};
      worker.onerror = local;
      worker.postMessage({board, level} satisfies Question);
    } catch {local();}
    return () => {clearTimeout(timer); worker?.terminate();};
  }, [thinking, board, level]);

  const title = result === 1 ? 'You win!' : result === 2 ? 'Computer wins' : 'Draw';
  return <main className="arc-game"><LearningTip tip={() => connectFourTip(board, thinking)}/>
    {thinking && <span aria-hidden="true"><Thinking /></span>}
    <Board board={board} last={last} focus={focus} canPlay={!result && !thinking} names={['your disc', 'computer disc']}
      play={column => play(board, column, 1)} full={column => setNote(fullColumn(column))} />
    <div className="arc-message" aria-live={result ? 'off' : 'polite'}>{result ? title : note || (thinking ? 'Computer is thinking…'
      : last >= 0 && board.flat()[last] === 2 ? `Computer played column ${last % 7 + 1}. Your turn.` : 'Your turn')}</div>
    <GameAction inProgress={board.flat().some(Boolean)} result={result ? title : null} victory={result === 1} className="play arc-action"
      onClick={() => {setBoard(initial()); focus.restart();}}>New round</GameAction>
    <div className="arc-score">Wins {record.wins} · Draws {record.draws} · Losses {record.losses}</div>
  </main>;
}
