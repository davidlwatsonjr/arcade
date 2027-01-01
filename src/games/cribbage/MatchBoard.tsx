import {useEffect, useRef, useState} from 'react';
import type {Action, Finished, View} from '../../../server/src/cribbage/match.mjs';
import {GameAction} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {LastRound, sentence, useSeenRound} from '../../multiplayer/LastRound';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {CountedRows, CribbageScore, CribbageTable, Scoring} from './CribbageTable';
import {fullText, goText, overText, pip, stepsText, type Card, type Side, type Step} from './engine';
import './style.css';

export default function CribbageMatchBoard({id, view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const {round, phase, scores, dealer, turn, hand, other, kept, given, starter, count, sequence, shown, events, news, finished} = view, opponent = names[2 - seat];
  const [chosen, setChosen] = useState<string[]>([]);
  const [refused, setRefused] = useState<Card>();
  const [seen, setSeen] = useSeenRound(id);
  const root = useRef<HTMLDivElement>(null), focus = useBoardFocus(0, hand.length), position = JSON.stringify(view);
  const ended = phase === 'round-end' || phase === 'match-end', discarding = phase === 'discard', sent = given.length > 0;
  const legal = phase === 'peg' && turn === seat ? hand.filter(card => pip(card) + count <= 31) : [];
  const missed = !ended && !!finished && seen < finished.round;
  useEffect(() => setRefused(undefined), [position, canAct]);
  useEffect(() => {if (ended) setSeen(round);}, [ended, round]);
  // The button that dealt the hand is gone. The new hand takes its focus.
  const shownRound = useRef(round);
  useEffect(() => {
    if (shownRound.current !== round) {setChosen([]); focus.restart();}
    shownRound.current = round;
  }, [round]);

  // A player can act several times in a row. Tell only what is new since the board last changed.
  const told = useRef<{position: string; from: number; news: Step[]}>({position: '', from: 0, news: []}), before = told.current;
  if (before.position !== position) {
    const more = news.length > before.news.length && before.news.every((step, at) => JSON.stringify(step) === JSON.stringify(news[at]));
    told.current = {position, from: more ? before.news.length : 0, news};
  }

  const lost = () => !document.activeElement || document.activeElement === document.body;
  async function play(action: Action) {
    if (missed) setSeen(finished!.round);
    await submit(action);
  }
  async function startNext() {
    await play({kind: 'next', round});
    // After a failed request the button is still there, also when it was pressed in the dialog.
    if (lost()) root.current?.querySelector<HTMLElement>('.round-next')?.focus({preventScroll: true});
  }
  async function use(card: Card, at: number) {
    if (discarding) {
      const full = chosen.length === 2 && !chosen.includes(card.id);
      setRefused(full ? card : undefined);
      if (!full) setChosen(chosen.includes(card.id) ? chosen.filter(id => id !== card.id) : [...chosen, card.id]);
      return;
    }
    if (!legal.includes(card)) return setRefused(card);
    await play({kind: 'peg', card: card.id});
    // The card and its button are gone once it was played. The card next to it takes the focus.
    requestAnimationFrame(() => {
      if (!lost()) return;
      if (hand.length > 1) focus.focus(Math.max(0, Math.min(at, hand.length - 2)));
      else root.current?.focus({preventScroll: true});
    });
  }

  /** You are side 0 in the texts. */
  const relative = (side: Side) => Number(side !== seat - 1) as Side;
  function newsText(steps: Step[], dealer: 1 | 2) {
    // The match status tells who won.
    const mine = steps.filter(step => step.kind !== 'won').map(step => 'side' in step ? {...step, side: relative(step.side)} : step);
    return stepsText(mine, {dealer: relative(dealer - 1 as Side), scores}, opponent);
  }
  const owner = (side: Side) => relative(side) ? `${opponent}’s` : 'Your';
  const counted = ({hands}: Finished) => hands.map(({side, cards, items}, at) => ({name: `${owner(side)} ${at === 2 ? 'crib' : 'hand'}`, cards, items}));
  const pegged = (list: View['events']) => [seat - 1, 2 - seat].map(side => ({name: relative(side as Side) ? opponent : 'You', items: list.filter(event => event.side === side)}));

  const latest = newsText(news.slice(told.current.from), dealer);
  function message() {
    const result = discarding && finished ? `Hand ${round}. The result of hand ${finished.round} is below.` : missed ? `Hand ${finished!.round} has ended. Its result is below.` : '';
    if (ended) return `${latest} ${over || status === 'Offline' ? sentence(status) : ''}`;
    if (discarding) {
      if (sent || over) return `${sent ? 'You sent two cards. ' : ''}${sentence(status)}`;
      if (!canAct) return sentence(status);
      return refused ? fullText : `${result} ${other === 4 ? `${opponent} has sent two cards. ` : ''}Choose two for ${dealer === seat ? 'your' : `${opponent}’s`} crib.`;
    }
    if (turn !== seat || over) return `${result} ${latest} ${sentence(status)}`;
    // Sending or offline on your own turn: the latest cards were already told.
    if (!canAct) return sentence(status);
    return refused ? overText(refused, count) : `${result} ${latest} ${legal.length ? sentence(status) : goText}`;
  }

  const mine = [scores[seat - 1], scores[2 - seat]] as [number, number];
  return <div className="crib-game crib-match" ref={root} tabIndex={-1}>
    <CribbageTable opponent={opponent} youDeal={dealer === seat} starter={starter} counted={ended ? counted(finished!) : []} count={count}
      crib={ended ? '' : discarding ? `${chosen.length} of 2 chosen` : '4 cards, face down'} sent={sent && !ended ? given : undefined}
      pile={shown ?? sequence} done={!!shown} kept={kept} playing={phase === 'peg' && turn !== seat && !over && `· ${opponent} plays`}
      phase={ended ? undefined : discarding ? 'discard' : 'peg'} hand={hand} other={other} actions={!over} yours={canAct} legal={legal} chosen={sent ? [] : chosen}
      focus={focus} onPlay={(card, at) => void use(card, at)} onSend={() => void play({kind: 'discard', cards: chosen})} onGo={() => void play({kind: 'go'})} />
    {/* The result dialog reads out how a hand ended. */}
    <MatchMessage position={position} status={canAct ? undefined : status} over={over || ended}>{message().trim()}</MatchMessage>
    {ended && !over && <GameAction key={round} result="Hand complete" detail={latest} className="play arc-action" aria-disabled={!canAct || undefined}
      onClick={() => {if (canAct) void startNext();}}>Next hand</GameAction>}
    {next(view.result ? latest : undefined)}
    <CribbageScore scores={mine} opponent={opponent} round={round} />
    {ended && <Scoring counted={counted(finished!)} pegged={pegged(events)} />}
    {!ended && finished && <LastRound key={finished.round} open={discarding || missed} title={`Hand ${finished.round} result`}>
      <p>{newsText(finished.news, finished.dealer)}</p>
      <div className="ex-card-table"><CountedRows counted={counted(finished)} /></div>
      <Scoring counted={counted(finished)} pegged={pegged(finished.events)} />
    </LastRound>}
  </div>;
}
