import {useEffect, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {backgammonTip} from '../../learning/hints';
import {bearOffs, Board, choices} from './Board';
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
  const off = yours ? bearOffs(s, selected) : [];
  const act = (next: (s: State) => State) => {set(next); setChosen(null);};
  const move = (m: Move) => act(s => play(s, m));
  const [label, ready, press] = !yours || !s.rolled ? ['Roll dice', yours, () => act(s => roll(s))] as const
    : off.length ? [`Bear off with ${off[0].die}`, true, () => move(off[0])] as const
    : ['End turn', !legal.length, () => act(endTurn)] as const;
  const title = s.winner === 0 ? 'You win!' : 'Computer wins';
  return <main className="arc-game arc-wide backgammon-game"><LearningTip tip={() => backgammonTip(s, selected)} />
    {thinking && <span aria-hidden="true"><Thinking /></span>}
    <Board s={s} selected={selected} select={setChosen} move={move} focus={focus} />
    {!over && <div className="ex-actions" ref={actions.board}>
      <button type="button" className={ready ? 'play' : undefined} aria-disabled={!ready || undefined} onClick={() => {if (ready) press();}}>{label}</button>
      {off.slice(1).map(m => <button type="button" className="play" key={m.die} onClick={() => {move(m); actions.focus(0);}}>Bear off with {m.die}</button>)}
      <button type="button" aria-disabled={!canUndo(s) || undefined} onClick={() => {if (canUndo(s)) act(undo);}}>Undo</button>
    </div>}
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>
      {over ? `${title}${s.winner ? '.' : ''} ${resultDetail(s)}` : typeof selected === 'number' ? choices(s, selected) : describe(s)}</div>
    <GameAction result={over && title} detail={over ? resultDetail(s) : undefined} victory={s.winner === 0} inProgress={!over && (s.turns > 1 || s.turn === 1 || s.rolled)}
      className="arc-secondary" onClick={() => {act(s => ({...fresh(), games: s.games})); actions.restart();}}>New game</GameAction>
    <div className="arc-score">Wins {s.games[0]} · Losses {s.games[1]}</div>
  </main>;
}
