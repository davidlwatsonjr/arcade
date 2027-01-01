import {useMemo, useRef} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {waiting} from '../../multiplayer/matchPresentation';
import type {Last, State} from '../../../server/src/mancala/engine.mjs';
import type {Action, View} from '../../../server/src/mancala/match.mjs';
import {Board} from './Board';
import {describe, lastMove, options, pitNumber, resultDetail, type Rival} from './engine';
import {useSowing} from './useSowing';

/** The match with this player as side 0, whose pits are in the bottom row. */
function fromSeat({pits, turn, last, result}: View, seat: number): State & {last?: Last & {before: number[]}} {
  const turned = seat === 2, turn7 = (pit: number) => turned ? (pit + 7) % 14 : pit, mine = turned ? [...pits.slice(7), ...pits.slice(0, 7)] : pits;
  return {pits: mine, turn: turn === seat ? 0 : 1, winner: result === null ? null : result === 'draw' ? 2 : result === seat ? 0 : 1,
    last: last ? {...last, from: turn7(last.from), before: last.before.map(turn7), swept: turned && last.swept ? [last.swept[1], last.swept[0]] : last.swept, after: mine} : undefined};
}

export default function MatchBoard({view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const position = JSON.stringify(view), name = names[2 - seat] ?? 'Opponent';
  // The server repeats an unchanged match, which must not start the sowing again.
  const latest = useMemo(() => fromSeat(JSON.parse(position), seat), [position, seat]);
  const focus = useBoardFocus(6), {state: s, sowing} = useSowing(latest), shown = JSON.stringify(s);
  /** The board still shows an earlier move than the latest. */
  const behind = s !== latest, ready = canAct && !behind;
  const rival: Rival = {name, its: 'their', again: 'They play again.', inText: name, next: waiting + '.'};
  // A player can sow several times in a row. Tell only what is new since the board last changed.
  const told = useRef({shown: '', from: 0, pits: [] as number[]}), run = s.last ? [...s.last.before, s.last.from] : [];
  if (told.current.shown !== shown) {
    const old = told.current.pits, more = run.length > old.length && old.every((pit, i) => pit === run[i]);
    told.current = {shown, from: more ? old.length : 0, pits: run};
  }
  const missed = run.slice(told.current.from, -1).map(pitNumber);
  const earlier = missed.length ? `${s.last!.from < 7 ? 'You' : name} first sowed from pit${missed.length > 1 ? 's' : ''} ${missed.join(', ').replace(/, (\d)$/, ' and $1')}. ` : '';
  const text = behind ? earlier + describe(s, rival) : over ? `${status}.` + (s.winner === null ? '' : ' ' + earlier + resultDetail(s, rival))
    : canAct || status === waiting ? earlier + describe(s, rival) : status;

  return <div className="ex-mancala-match" data-sowing={!!sowing || undefined}>
    <Board pits={sowing?.pits ?? s.pits} falling={sowing?.falling} last={sowing ? null : lastMove(s)} focus={focus} rival={name}
      legal={ready && !sowing ? options(s) : []} play={pit => void submit({kind: 'sow', pit})} />
    {/* Like the board, the text and the result wait for the last seed. */}
    <MatchMessage position={shown} status={canAct || behind ? undefined : status} over={over && !behind}>{sowing ? '' : text}</MatchMessage>
    {!sowing && !behind && next(s.winner === null ? undefined : `${s.pits[6]} to ${s.pits[13]} seeds`)}
  </div>;
}
