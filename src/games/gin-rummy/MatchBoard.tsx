import {useEffect, useRef, useState, type ReactNode} from 'react';
import type {Action, Finished, View} from '../../../server/src/gin-rummy/match.mjs';
import {DisclosureChevron} from '../../components/DisclosureChevron';
import {GameAction} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {discardText, drawText, nameCard, settlementText, turnText, voidText} from './engine';
import {GinTable, Shown, useHandOrder} from './GinTable';
import './style.css';

/** Both hands of a finished round, the opponent's first. */
function Hands({round, seat, opponent}: {round: Finished; seat: number; opponent: string}) {
  const shown = (at: number, name: string) => <Shown name={name} hand={round.hands[at - 1]} discard={round.knocker === at ? round.last?.gave : undefined} />;
  return <>{shown(3 - seat, opponent)}{shown(seat, 'You')}</>;
}

/** The last round stays readable while the next one is played. It starts open when that round has just begun. */
function Before({start, title, children}: {start: boolean; title: string; children: ReactNode}) {
  const [open] = useState(start);
  return <details className="gin-before" open={open || undefined}><summary>{title} <DisclosureChevron /></summary>{children}</details>;
}

export default function GinRummyMatchBoard({view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const {round, phase, scores, turn, hand, other, stock, top, taken, drawnId, last, finished} = view, opponent = names[2 - seat];
  const [order] = useHandOrder();
  const [selectedId, setSelectedId] = useState<string>();
  const piles = useBoardFocus(0), position = JSON.stringify(view), yours = turn === seat, ended = phase === 'round-end';
  useEffect(() => setSelectedId(undefined), [position]);
  // The button that started the round is gone. The piles take its focus.
  const shown = useRef(round);
  useEffect(() => {
    if (shown.current !== round) piles.restart();
    shown.current = round;
  }, [round]);

  function result({hands, knocker, ...knock}: Finished) {
    return knocker ? settlementText({...knock, side: knocker === seat ? 0 : 1, knocker: hands[knocker - 1], defender: hands[2 - knocker]}, opponent) : voidText;
  }
  function told() {
    // The player who is not on turn made the last finished turn.
    if (!yours && phase === 'discard') return `${opponent} ${taken ? `took the ${nameCard(taken)}` : 'drew from the stock'}.`;
    if (last && phase === 'draw') return turnText(yours ? opponent : 'You', last);
    return !last && phase === 'draw' && finished ? `Round ${round}. The round ${finished.round} result is below.` : '';
  }
  const message = ended ? [result(finished!), ...(over || !canAct ? [status + '.'] : [])]
    : over ? [phase === 'draw' || !yours ? told() : '', status + '.']
    // Sending or offline on your own turn: the last turn was already told.
    : !yours ? [told(), status + '.'] : !canAct ? [status + '.'] : phase === 'draw' ? [told(), drawText(top)] : [discardText(hand, taken?.id ?? null, drawnId, selectedId)];

  return <div className="gin-game gin-match">
    {ended ? <div className="ex-card-table"><Hands round={finished!} seat={seat} opponent={opponent} /></div>
      : <GinTable opponent={opponent} playing={!yours && !over && '· playing'} other={other} hand={hand} stock={stock} top={top} phase={canAct ? phase : undefined} over={over}
        takenId={yours ? taken?.id : null} drawnId={drawnId} piles={piles} order={order} selectedId={selectedId} onSelect={setSelectedId}
        onDraw={from => void submit({kind: 'draw', from})} onDiscard={(card, knock) => void submit({kind: knock ? 'knock' : 'discard', card})} />}
    <MatchMessage position={position} status={canAct ? undefined : status} over={over}>{message.filter(Boolean).join(' ')}</MatchMessage>
    {ended && !over && <GameAction key={round} result={!finished!.winner ? 'No points' : finished!.winner === seat ? 'You won the round' : 'You lost the round'} victory={finished!.winner === seat}
      detail={result(finished!)} className="play arc-action" disabled={!canAct} onClick={() => void submit({kind: 'next', round})}>Next round</GameAction>}
    {next(view.result ? result(finished!) : undefined)}
    <div className="arc-score">Round {round} · You {scores[seat - 1]} · {opponent} {scores[2 - seat]} · First to 100</div>
    {!ended && finished && <Before key={finished.round} start={!last && phase === 'draw'} title={`Round ${finished.round} result`}>
      <p>{result(finished)}</p>
      <div className="ex-card-table"><Hands round={finished} seat={seat} opponent={opponent} /></div>
    </Before>}
  </div>;
}
