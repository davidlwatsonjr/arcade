import {useMemo} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {waiting} from '../../multiplayer/matchPresentation';
import type {Action, View} from '../../../server/src/chinese-checkers/match.mjs';
import {Board, firstHole, useSelection} from './Board';
import {reason, statusText, told, type Rival, type Rules} from './engine';

/** The same place seen from the other seat: half a turn around the center. */
const turned = (hole: string) => hole.split(',').map(n => 0 - Number(n)).join(',');

/** The match with this player as side 0, whose checkers start at the bottom. */
function fromSeat({pieces, turn, last, result}: View, seat: number): Rules {
  const see = (holes: string[]) => seat === 2 ? holes.map(turned) : holes;
  return {pieces: [see(pieces[seat - 1]), see(pieces[2 - seat])], turn: turn === seat ? 0 : 1, winner: result === null ? null : result === seat ? 0 : 1,
    moves: last ? 1 : 0, last: last ? {side: last.seat === seat ? 0 : 1, path: see(last.path)} : undefined};
}

export default function MatchBoard({view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const position = JSON.stringify(view), name = names[2 - seat] ?? 'Opponent';
  // The server repeats an unchanged match, which must not clear what was selected.
  const s = useMemo(() => fromSeat(JSON.parse(position), seat), [position, seat]);
  const focus = useBoardFocus(firstHole), send = (hole: string) => seat === 2 ? turned(hole) : hole;
  const selection = useSelection(s, canAct, (from, to) => void submit({kind: 'move', from: send(from), to: send(to)}));
  const rival: Rival = {name, inText: name, its: 'their', short: name, label: 'Their', checker: `${name}’s checker`, goal: `${name}’s goal`, goalOf: `${name}’s`, next: waiting + '.'};
  const why = s.winner === null ? undefined : reason(s, rival), {tapped} = selection, selected = canAct ? selection.selected : undefined;
  const text = over ? `${status}. ${why ? told(s, rival) + why : ''}`.trim()
    : !canAct && status !== waiting ? status
    : view.last?.skipped && !selected && !tapped ? told(s, rival) + (s.turn ? `You have no legal move, so ${name} moves again. ${rival.next}` : `${name} has no legal move, so you move again. Select one of your checkers.`)
    : statusText(s, {selected, tapped}, rival);

  return <div className={'cc-game cc-match' + (over ? ' over' : '')}>
    <Board s={s} focus={focus} selection={{...selection, selected}} rival={rival} />
    <MatchMessage position={position} status={canAct ? undefined : status} over={over}>{text}</MatchMessage>
    {next(why)}
  </div>;
}
