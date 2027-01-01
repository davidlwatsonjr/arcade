import {useEffect, useRef, useState, type ReactNode} from 'react';
import type {Action, Finished, View} from '../../../server/src/gin-rummy/match.mjs';
import {DisclosureChevron} from '../../components/DisclosureChevron';
import {GameAction} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {discardText, drawnText, drawText, settlementText, turnText, voidText} from './engine';
import {GinTable, Shown, useHandOrder} from './GinTable';
import './style.css';

/** Both hands of a finished round, the opponent's first. */
function BothHands({round, seat, opponent}: {round: Finished; seat: number; opponent: string}) {
  const shown = (at: number, name: string) => <Shown name={name} hand={round.hands[at - 1]} discard={round.knocker === at ? round.last?.gave : undefined} />;
  return <>{shown(3 - seat, opponent)}{shown(seat, 'You')}</>;
}

/** The last round stays readable while the next one is played. */
function LastRound({open, title, children}: {open: boolean; title: string; children: ReactNode}) {
  // Later changes leave it as the player has it.
  const [atFirst] = useState(open);
  return <details className="gin-last" open={atFirst || undefined}><summary>{title} <DisclosureChevron /></summary>{children}</details>;
}

/** The latest round whose result this browser tab has shown. A player can be away while a round ends and the next one starts. */
function useSeenRound(id: string) {
  const key = 'arcade:gin-rummy-seen:' + id;
  const [seen, setSeen] = useState(() => {try {return Number(sessionStorage.getItem(key)) || 0;} catch {return 0;}});
  return [seen, (round: number) => {
    setSeen(round);
    try {sessionStorage.setItem(key, String(round));} catch {/* It is only told again after a reload. */}
  }] as const;
}

const sentence = (status: string) => status.endsWith('…') ? status : status + '.';

export default function GinRummyMatchBoard({id, view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const {round, phase, scores, turn, hand, other, stock, top, taken, drawnId, last, finished} = view, opponent = names[2 - seat];
  const [order] = useHandOrder();
  const [selectedId, setSelectedId] = useState<string>();
  const [seen, setSeen] = useSeenRound(id);
  const root = useRef<HTMLDivElement>(null), piles = useBoardFocus(0);
  const position = JSON.stringify(view), yours = turn === seat, ended = phase === 'round-end';
  const starting = !last && phase === 'draw', missed = !ended && !!finished && seen < finished.round;
  useEffect(() => setSelectedId(undefined), [position]);
  useEffect(() => {if (ended) setSeen(round);}, [ended, round]);
  // The button that started the round is gone. The piles take its focus.
  const shownRound = useRef(round);
  useEffect(() => {
    if (shownRound.current !== round) piles.restart();
    shownRound.current = round;
  }, [round]);

  async function play(action: Action) {
    if (missed) setSeen(finished!.round);
    await submit(action);
  }
  async function startNext() {
    await play({kind: 'next', round});
    // After a failed request the button is still there, also when it was pressed in the dialog.
    if (!document.activeElement || document.activeElement === document.body) root.current?.querySelector<HTMLElement>('.round-next')?.focus({preventScroll: true});
  }

  function result({hands, knocker, ...knock}: Finished) {
    return knocker ? settlementText({...knock, side: knocker === seat ? 0 : 1, knocker: hands[knocker - 1], defender: hands[2 - knocker]}, opponent) : voidText;
  }
  function latest() {
    const before = starting && finished ? `Round ${round}. The round ${finished.round} result is below.` : missed ? `Round ${finished!.round} has ended. Its result is below.` : '';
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
      detail={result(finished!)} className="play arc-action" aria-disabled={!canAct || undefined} onClick={() => {if (canAct) void startNext();}}>Next round</GameAction>}
    {next(view.result ? result(finished!) : undefined)}
    <div className="arc-score">Round {round} · You {scores[seat - 1]} · {opponent} {scores[2 - seat]} · First to 100</div>
    {!ended && finished && <LastRound key={finished.round} open={starting || missed} title={`Round ${finished.round} result`}>
      <p>{result(finished)}</p>
      <div className="ex-card-table"><BothHands round={finished} seat={seat} opponent={opponent} /></div>
    </LastRound>}
  </div>;
}
