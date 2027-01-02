import {useState} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {waiting} from '../../multiplayer/matchPresentation';
import type {Action, View} from '../../../server/src/backgammon/match.mjs';
import {Actions, Board, choices} from './Board';
import {boardKey, describe, describeTurn, fresh, lastTurn, options, play, resultDetail, rolloff, undo, type Move, type Rival, type State} from './engine';
import './style.css';

/** The match as a solo game with this player as side 0. */
const fromView = ({board, bar, off, turn, dice, last, result}: View, seat: number): State => ({...fresh(), board, bar, off, dice,
  turn: turn === seat ? 0 : 1, rolled: dice.length > 0, winner: result === null ? null : result === seat ? 0 : 1,
  // Turn 0 is never the current one, so it cannot be taken back.
  trail: last ? {side: last.seat === seat ? 0 : 1, turns: 0, from: {...last.before, dice: last.dice}, moves: last.moves, after: boardKey({board, bar, off})} : undefined});

export default function MatchBoard({view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const position = JSON.stringify(view), name = names[2 - seat] ?? 'Opponent', rival: Rival = {name, its: `${name}’s`, home: 'Their', inText: name};
  // The moves of your turn stay on this device, where they can be undone, until End turn sends them together.
  const [draft, setDraft] = useState<{from: string; s: State}>(), [chosen, setChosen] = useState<number | null>(null);
  const focus = useBoardFocus(18), actions = useBoardFocus(0);
  const yours = view.turn === seat && !over, s = yours && draft?.from === position ? draft.s : fromView(view, seat);
  const legal = canAct ? options(s) : [], moved = lastTurn(s);
  const selected = legal[0]?.from === 'bar' ? 'bar' : legal.some(m => m.from === chosen) ? chosen : null;
  const keep = (s: State) => {setDraft({from: position, s}); setChosen(null);};
  const send = ({trail}: State) => void submit({kind: 'move', steps: trail!.moves});
  function move(m: Move) {
    const after = play(s, m);
    // The last checker off wins at once. Until the server has it, the turn can still be sent again or undone.
    keep({...after, winner: null});
    if (after.winner !== null) send(after);
  }
  const opening = !view.last && !(yours && moved) ? rolloff(view.opening, rival) + ' ' : '';
  const text = over ? `${status}.` + (s.winner === null ? '' : ' ' + resultDetail(s, rival))
    : canAct ? typeof selected === 'number' ? choices(legal, selected) : opening ? opening + 'Choose a checker.' : describe(s, rival)
      : status === waiting ? (opening || (s.rolled ? describe(s, rival) : moved ? describeTurn(moved, 0, rival) : '') + ' ') + `${status}.` : status;
  return <div className="backgammon-game backgammon-match">
    <Board s={s} rival={rival} legal={legal} selected={selected} select={setChosen} move={move} focus={focus} />
    {!over && <Actions s={s} actions={actions} ready={canAct} legal={legal} selected={selected} move={move}
      roll={() => void submit({kind: 'roll'})} end={() => send(s)} undo={() => keep(undo(s))} />}
    <MatchMessage position={position} status={canAct ? undefined : status} over={over}>{text}</MatchMessage>
    {next(s.winner === null ? undefined : `${s.off[0]} to ${s.off[1]} checkers off`)}
  </div>;
}
