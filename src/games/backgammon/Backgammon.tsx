import {useEffect, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {backgammonTip} from '../../learning/hints';
import {Actions, Board, choices} from './Board';
import {computerStep, describe, endTurn, fresh, options, play, resultDetail, roll, undo, type Move, type State} from './engine';
import './style.css';

export function Backgammon({onBack}: {onBack: () => void}) {
  const [s, set] = usePersistentState<State>('arcade:backgammon:v1', fresh);
  const [chosen, setChosen] = useState<number | null>(null);
  const focus = useBoardFocus(18), actions = useBoardFocus(0);
  const over = s.winner !== null, thinking = s.turn === 1 && !over, yours = s.turn === 0 && !over;
  useEffect(() => {
    if (!thinking) return;
    const timer = setTimeout(() => set(x => computerStep(x)), computerDelay(430));
    return () => clearTimeout(timer);
  }, [s, set]);
  const legal = yours ? options(s) : [];
  // A checker on the bar must enter first, so it is always the selected one.
  const selected = legal[0]?.from === 'bar' ? 'bar' : legal.some(m => m.from === chosen) ? chosen : null;
  const act = (next: (s: State) => State) => {set(next); setChosen(null);};
  const move = (m: Move) => act(s => play(s, m));
  const title = s.winner === 0 ? 'You win!' : 'Computer wins';
  return <main className="arc-game arc-wide backgammon-game"><LearningTip tip={() => backgammonTip(s, selected)} />
    {thinking && <span aria-hidden="true"><Thinking /></span>}
    <Board s={s} legal={legal} selected={selected} select={setChosen} move={move} focus={focus} />
    {!over && <Actions s={s} actions={actions} ready={yours} legal={legal} selected={selected} move={move}
      roll={() => act(s => roll(s))} end={() => act(endTurn)} undo={() => act(undo)} />}
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>
      {over ? `${title}${s.winner ? '.' : ''} ${resultDetail(s)}` : typeof selected === 'number' ? choices(legal, selected) : describe(s)}</div>
    <GameAction result={over && title} detail={over ? resultDetail(s) : undefined} victory={s.winner === 0} inProgress={!over && (s.turns > 1 || s.turn === 1 || s.rolled)}
      className="arc-secondary" onClick={() => {act(s => ({...fresh(), games: s.games})); actions.restart();}}>New game</GameAction>
    <div className="arc-score">Wins {s.games[0]} · Losses {s.games[1]}</div>
  </main>;
}
