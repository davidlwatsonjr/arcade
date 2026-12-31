import {useEffect, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {backgammonTip} from '../../learning/hints';
import {Board, choices} from './Board';
import {canUndo, computerStep, describe, endTurn, fresh, options, play, resultDetail, roll, undo, type Move, type State} from './engine';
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
  const off = legal.filter(m => m.to === 'off' && m.from === selected);
  const act = (next: (s: State) => State) => {set(next); setChosen(null);};
  const move = (m: Move) => act(s => play(s, m));
  // Each action keeps its place, so a second tap never reaches a different one.
  const action = (label: string, ready: boolean, press: () => void, primary = true) =>
    <button type="button" className={ready && primary ? 'play' : undefined} aria-disabled={!ready || undefined} onClick={() => {if (ready) press();}}>{label}</button>;
  const title = s.winner === 0 ? 'You win!' : 'Computer wins';
  return <main className="arc-game arc-wide backgammon-game"><LearningTip tip={() => backgammonTip(s, selected)} />
    {thinking && <span aria-hidden="true"><Thinking /></span>}
    <Board s={s} legal={legal} selected={selected} select={setChosen} move={move} focus={focus} />
    {!over && <div className="ex-actions" ref={actions.board}>
      <div>{off.length ? action(`Bear off with ${off[0].die}`, true, () => move(off[0])) : action('Roll dice', yours && !s.rolled, () => act(s => roll(s)))}
        {off.slice(1).map(m => <button type="button" className="play" key={m.die} onClick={() => {move(m); actions.focus(0);}}>Bear off with {m.die}</button>)}</div>
      {action('End turn', yours && s.rolled && !legal.length, () => act(endTurn))}
      {action('Undo', canUndo(s), () => act(undo), false)}
    </div>}
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>
      {over ? `${title}${s.winner ? '.' : ''} ${resultDetail(s)}` : typeof selected === 'number' ? choices(legal, selected) : describe(s)}</div>
    <GameAction result={over && title} detail={over ? resultDetail(s) : undefined} victory={s.winner === 0} inProgress={!over && (s.turns > 1 || s.turn === 1 || s.rolled)}
      className="arc-secondary" onClick={() => {act(s => ({...fresh(), games: s.games})); actions.restart();}}>New game</GameAction>
    <div className="arc-score">Wins {s.games[0]} · Losses {s.games[1]}</div>
  </main>;
}
