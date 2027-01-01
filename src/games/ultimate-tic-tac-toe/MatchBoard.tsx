import {useEffect, useState} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {waiting} from '../../multiplayer/matchPresentation';
import type {Action, View} from '../../../server/src/ultimate-tic-tac-toe/match.mjs';
import {Board} from './Board';
import {describe, refuse, type State} from './engine';

const marks = [null, 'X', 'O'] as const;

export default function MatchBoard({view, seat, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const {cells, boards, target, turn, moves, result, last} = view, mine = marks[seat]!, position = JSON.stringify(view);
  const s: State = {cells, boards, target, turn: marks[turn], moves, winner: typeof result === 'number' ? marks[result] : result, last};
  const focus = useBoardFocus(40);
  const [refused, setRefused] = useState({position, text: '', times: 0});
  const refusal = canAct && refused.position === position ? refused : undefined;
  // Sending a move or losing the connection ends a refusal, so it does not come back later.
  useEffect(() => {if (!canAct) setRefused(old => ({...old, text: ''}));}, [canAct]);
  const reason = result === null ? undefined : result === 'draw' ? 'Every board is finished.' : 'Three boards in a line.';
  // While the other player is on turn, both see where the next move may go.
  const text = over ? [status, reason].filter(Boolean).join('. ')
    : canAct ? refusal?.text || describe(s, mine, 'opponent')
      : status === waiting ? `${status}. ${describe(s, mine, 'opponent')}` : status;

  return <div className={over ? 'ultimate-game over' : 'ultimate-game'}>
    <p className="utt-you">You are <b data-mark={mine}>{mine}</b></p>
    <Board s={s} focus={focus} canPlay={canAct} rival="opponent" play={index => void submit({kind: 'mark', board: Math.floor(index / 9), cell: index % 9})}
      refuse={index => {if (canAct) setRefused(({times}) => ({position, text: refuse(s, index), times: times + 1}));}} />
    <MatchMessage position={position} status={canAct ? undefined : status} over={over} again={refusal?.times}>{text}</MatchMessage>
    {next(reason)}
  </div>;
}
