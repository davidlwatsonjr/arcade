import {useEffect, useState} from 'react';
import type {Action, Finished, View} from '../../../server/src/gin-rummy/match.mjs';
import {GameAction} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage, sentence} from '../../multiplayer/MatchMessage';
import {LastRound, useRounds} from '../../multiplayer/rounds';
import {discardText, drawnText, drawText, settlementText, turnText, voidText, winningScore} from './engine';
import {GinTable, Shown, useHandOrder} from './GinTable';
import './style.css';

/** Both hands of a finished round, the opponent's first. */
function BothHands({round, seat, opponent}: {round: Finished; seat: number; opponent: string}) {
  const shown = (at: number, name: string) => <Shown name={name} hand={round.hands[at - 1]} discard={round.knocker === at ? round.last?.gave : undefined} />;
  return <>{shown(3 - seat, opponent)}{shown(seat, 'You')}</>;
}

export default function GinRummyMatchBoard({id, view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const {round, phase, scores, turn, hand, other, stock, top, taken, drawnId, last, finished} = view, opponent = names[2 - seat];
  const [order] = useHandOrder();
  const [selectedId, setSelectedId] = useState<string>();
  const piles = useBoardFocus(0);
  const position = JSON.stringify(view), yours = turn === seat, ended = phase === 'round-end';
  const starting = !last && phase === 'draw';
  const {root, missed, opening, play, startNext} = useRounds<Action>({id, round, position, canAct, ended, finished: finished?.round, onNewRound: () => piles.restart(), submit});
  useEffect(() => setSelectedId(undefined), [position]);
  function result({hands, knocker, ...knock}: Finished) {
    return knocker ? settlementText({...knock, side: knocker === seat ? 0 : 1, knocker: hands[knocker - 1], defender: hands[2 - knocker]}, opponent) : voidText;
  }
  function latest() {
    const before = !opening ? '' : starting && finished ? `Round ${round}. The round ${finished.round} result is below.` : missed ? `Round ${finished!.round} has ended. Its result is below.` : '';
    if (!yours && phase === 'discard') return `${before} ${drawnText(opponent, taken)}.`;
    // The player who is not on turn made the last finished turn.
    return last && phase === 'draw' ? `${before} ${turnText(yours ? opponent : 'You', last)}` : before;
  }
  function message() {
    if (ended) return `${result(finished!)} ${over || status === 'Offline' ? sentence(status) : ''}`;
    if (!yours || over) return `${latest()} ${sentence(status)}`;
    // Sending or offline on your own turn: the last turn was already told.
    if (!canAct) return sentence(status);
    return phase === 'draw' ? `${latest()} ${drawText(top)}` : discardText(hand, taken?.id ?? null, drawnId, selectedId);
  }

  return <div className="gin-game gin-match" ref={root}>
    {ended ? <div className="ex-card-table"><BothHands round={finished!} seat={seat} opponent={opponent} /></div>
      : <GinTable opponent={opponent} playing={!yours && !over && '· playing'} other={other} hand={hand} stock={stock} top={top} phase={canAct ? phase : undefined} over={over}
        takenId={yours ? taken?.id : null} drawnId={drawnId} piles={piles} order={order} selectedId={selectedId} onSelect={setSelectedId}
        onDraw={from => void play({kind: 'draw', from})} onDiscard={(card, knock) => void play({kind: knock ? 'knock' : 'discard', card})} />}
    {/* The result dialog reads out how a round ended. */}
    <MatchMessage position={position} status={canAct ? undefined : status} over={over || ended}>{message().trim()}</MatchMessage>
    {ended && !over && <GameAction key={round} result={!finished!.winner ? 'No points' : finished!.winner === seat ? 'You won the round' : 'You lost the round'} victory={finished!.winner === seat}
      detail={result(finished!)} className="play arc-action" aria-disabled={!canAct || undefined} onClick={() => void startNext()}>Next round</GameAction>}
    {next(view.result ? result(finished!) : undefined)}
    <div className="arc-score">Round {round} · You {scores[seat - 1]} · {opponent} {scores[2 - seat]} · First to {winningScore}</div>
    {!ended && finished && <LastRound key={finished.round} open={starting || missed} title={`Round ${finished.round} result`}>
      <p>{result(finished)}</p>
      <div className="ex-card-table"><BothHands round={finished} seat={seat} opponent={opponent} /></div>
    </LastRound>}
  </div>;
}
