import {useEffect, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {LearningTip} from '../../learning/Learning';
import {Board} from './Board';
import {cellLabel, computerMove, describe, fresh, legalMoves, play, refuse, type Level, type State} from './engine';

function tip(s: State) {
  if (s.winner) return 'Start again to practice sending your opponent to unfavorable boards.';
  if (s.turn !== 'X') return null;
  const legal = legalMoves(s);
  const move = legal.find(i => play(s, i).winner === 'X') ?? legal.find(i => play(s, i).boards[Math.floor(i / 9)] === 'X') ?? legal.find(i => i % 9 === 4) ?? legal[0];
  return move === undefined ? 'No legal moves.' : `Try this cell: ${cellLabel(move)}. Your cell determines which board your opponent may play next.`;
}

export function UltimateTicTacToe({onBack}: {onBack: () => void}) {
  const [s, set] = usePersistentState<State>('arcade:ultimate-ttt:v1', fresh);
  const [level] = useProfileState<Level>('arcade:ultimate-ttt:level', 'medium');
  const [record, setRecord] = useProfileState('arcade:ultimate-ttt:record', {wins: 0, losses: 0, draws: 0});
  const [refused, setRefused] = useState({text: '', times: 0});
  const focus = useBoardFocus(40);
  const thinking = s.turn === 'O' && !s.winner;

  function move(index: number) {
    const next = play(s, index);
    if (next === s) return;
    set(next);
    if (!next.winner) return;
    const kind = next.winner === 'X' ? 'wins' : next.winner === 'O' ? 'losses' : 'draws';
    setRecord(old => ({...old, [kind]: old[kind] + 1}));
  }
  useEffect(() => {
    if (!thinking) return;
    const timer = setTimeout(() => move(computerMove(s, level)), computerDelay(430));
    return () => clearTimeout(timer);
  }, [thinking, s, level]);
  useEffect(() => setRefused({text: '', times: 0}), [s]);

  const status = describe(s);
  return <main className="arc-game ultimate-game"><LearningTip tip={() => tip(s)} />
    {thinking && <span aria-hidden="true"><Thinking /></span>}
    <Board s={s} focus={focus} canPlay={!s.winner && !thinking} play={move}
      refuse={cell => {if (!s.winner && !thinking) setRefused(old => ({text: refuse(s, cell), times: old.times + 1}));}} />
    {/* A new element each time, so the same refusal is announced again. */}
    <div className="arc-message" aria-live={s.winner ? 'off' : 'polite'}>{refused.text ? <span key={refused.times}>{refused.text}</span> : status}</div>
    <GameAction inProgress={s.moves > 0} result={s.winner ? status : null} victory={s.winner === 'X'} className="play arc-action"
      onClick={() => {set(fresh()); focus.restart();}}>New game</GameAction>
    <div className="arc-score">{level[0].toUpperCase() + level.slice(1)} · Wins {record.wins} · Draws {record.draws} · Losses {record.losses} · Moves {s.moves}</div>
  </main>;
}
