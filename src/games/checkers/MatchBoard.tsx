import {useState} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {advance, type Board as Squares, type Play, type Square} from '../../../server/src/checkers/engine.mjs';
import type {Action, View} from '../../../server/src/checkers/match.mjs';
import {Board, endReason, turnNote, useChoice} from './Board';

/** The board from the other side. Applying it twice gives the same board again. */
const turned = (board: Squares): Squares => board.map(row => row.map(piece => piece && -piece).reverse()).reverse();
const across = (path: readonly Square[]) => path.map(([r, c]): Square => [7 - r, 7 - c]);

/** The match as this seat sees it: own pieces positive, at the bottom. */
function fromSeat({board, turn, result, drawn, last}: View, seat: number): Play {
  const side = (of: number) => of === seat ? 1 : -1, see = seat === 1 ? (path: Square[]) => path : across;
  return {board: seat === 1 ? board : turned(board), turn: side(turn), forced: null, drawn,
    finished: result === null ? 0 : result === 'draw' ? 'draw' : side(result),
    last: last && {side: side(last.seat), path: see(last.path), captured: see(last.captured)}};
}

export default function MatchBoard({view, seat, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  // Jumps stay on this screen until the whole turn is complete, and are then sent as one action.
  const [draft, setDraft] = useState<{from: string; game: Play; sent: boolean} | null>(null);
  const from = JSON.stringify(view), ours = draft?.from === from && !over ? draft : null;
  const game = ours?.game ?? fromSeat(view, seat), yours = canAct && !ours?.sent;
  const focus = useBoardFocus(40);
  const choice = useChoice(game, yours, move => {
    const after = advance(game, move), now = {from, game: after, sent: !after.forced};
    setDraft(now);
    // An accepted turn has arrived with the match by then. Otherwise, the last accepted board comes back.
    if (now.sent) void submit({kind: 'move', path: seat === 1 ? after.last!.path : across(after.last!.path)})
      .then(() => setDraft(old => old === now ? null : old));
  });
  const reason = endReason(game, 'opponent');

  return <div className="checkers-game">
    <Board game={game} yours={yours} choice={choice} focus={focus} rival="opponent" />
    <MatchMessage position={from} status={yours ? undefined : status} over={over}>{
      yours ? turnNote(game, choice, 'opponent', 'Your turn.') : [status, reason].filter(Boolean).join('. ')}</MatchMessage>
    {next(reason ?? undefined)}
  </div>;
}
