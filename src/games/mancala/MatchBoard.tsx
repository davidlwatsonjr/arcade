import {useMemo} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {waiting} from '../../multiplayer/matchPresentation';
import type {State} from '../../../server/src/mancala/engine.mjs';
import type {Action, View} from '../../../server/src/mancala/match.mjs';
import {Board} from './Board';
import {describe, lastMove, options, resultDetail, type Rival} from './engine';
import {useSowing} from './useSowing';

/** The match with this player as side 0, whose pits are in the bottom row. */
function fromSeat({pits, turn, last, result}: View, seat: number): State {
  const turned = seat === 2, mine = turned ? [...pits.slice(7), ...pits.slice(0, 7)] : pits;
  return {pits: mine, turn: turn === seat ? 0 : 1, winner: result === null ? null : result === 'draw' ? 2 : result === seat ? 0 : 1,
    last: last ? {...last, from: turned ? (last.from + 7) % 14 : last.from, swept: turned && last.swept ? [last.swept[1], last.swept[0]] : last.swept, after: mine} : undefined};
}

export default function MatchBoard({view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const position = JSON.stringify(view), name = names[2 - seat] ?? 'Opponent';
  // The server repeats an unchanged match, which must not start the sowing again.
  const s = useMemo(() => fromSeat(JSON.parse(position), seat), [position, seat]);
  const focus = useBoardFocus(6), sowing = useSowing(s);
  const rival: Rival = {name, its: 'their', again: 'They play again.', inText: name, next: waiting + '.'};
  const text = over ? `${status}.` + (s.winner === null ? '' : ' ' + resultDetail(s, rival))
    : canAct || status === waiting ? describe(s, rival) : status;

  return <div className="ex-mancala-match" data-sowing={!!sowing || undefined}>
    <Board pits={sowing?.pits ?? s.pits} falling={sowing?.falling} last={sowing ? null : lastMove(s)} focus={focus} rival={name}
      legal={canAct && !sowing ? options(s) : []} play={pit => void submit({kind: 'sow', pit})} />
    {/* Like the board, the text and the result wait for the last seed. */}
    <MatchMessage position={position} status={canAct ? undefined : status} over={over}>{sowing ? '' : text}</MatchMessage>
    {!sowing && next(s.winner === null ? undefined : `${s.pits[6]} to ${s.pits[13]} seeds`)}
  </div>;
}
