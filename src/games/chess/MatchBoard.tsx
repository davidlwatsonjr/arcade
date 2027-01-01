import {useMemo, useState} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {waiting} from '../../multiplayer/matchPresentation';
import {replay} from '../../../server/src/chess/engine.mjs';
import type {Action, View} from '../../../server/src/chess/match.mjs';
import {Board, describe, glyph, home, MoveList, sides, useChoice} from './Board';
import {lastMove} from './engine';
import './style.css';

export default function MatchBoard({view, seat, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const side = seat === 1 ? 'w' : 'b', position = view.moves.join(' ');
  // A move shows at once. If it was not accepted, the last accepted board comes back.
  const [draft, setDraft] = useState<{position: string; move: string} | null>(null);
  const sent = draft?.position === position && !over ? draft.move : undefined;
  const moves = useMemo(() => sent ? [...view.moves, sent] : view.moves, [position, sent]);
  const {chess, last} = useMemo(() => {const chess = replay(moves); return {chess, last: lastMove(chess)};}, [moves]);
  const focus = useBoardFocus(home(side)), yours = canAct && !sent;
  const choice = useChoice(chess, side, yours, focus, (from, to, promotion) => {
    const now = {position, move: replay(moves).move({from, to, promotion}).san};
    setDraft(now);
    void submit({kind: 'move', from, to, ...(promotion && {promotion: promotion as Action['promotion']})})
      .then(() => setDraft(old => old === now ? null : old));
  });
  const reason = view.reason && view.reason[0].toUpperCase() + view.reason.slice(1) + '.', check = chess.isCheck();
  const text = over ? [status, reason].filter(Boolean).join('. ')
    : yours ? choice.refused?.text || (last ? `Opponent: ${describe(last)}. ` : '') + (check ? 'You are in check.' : last ? 'Your turn.' : 'You start.')
      : status === waiting && check ? `${status}. Opponent is in check.` : status;

  return <div className="chess-game">
    <Board chess={chess} side={side} yours={yours} marked={[last?.from, last?.to]} choice={choice} focus={focus}/>
    <MatchMessage position={position} status={yours ? undefined : status} over={over} again={choice.refused?.times}>{text}</MatchMessage>
    {next(reason)}
    <div className="chess-history">
      <p className="chess-you">You are <span aria-hidden="true">{glyph(side, 'k')}</span> {sides[side]}</p>
      <MoveList moves={moves}/>
    </div>
  </div>;
}
