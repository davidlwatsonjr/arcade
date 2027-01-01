import {useEffect, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {useConfirm} from '../../components/confirm';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {usePhaseGuide} from '../../hooks/usePhaseGuide';
import {cribbageTip} from '../../learning/hints';
import {LearningTip} from '../../learning/Learning';
import {CribbageScore, CribbageTable, Scoring} from './CribbageTable';
import {allowed, computer, discard, go, handItems, peg, settle, start, statusText, type Card, type Side, type State} from './engine';
import './style.css';

/** The hands that were counted, in the order they count. */
function countedHands(s: State) {
  if (!s.starter || s.phase !== 'round-end' && s.phase !== 'match-end') return [];
  const pone = (1 - s.dealer) as Side;
  // Older saves do not say how far a won match was counted. List only what surely was.
  const counted = s.counted ?? (s.winner === null ? 3 : !s.message.endsWith('the match!') ? 0 : s.winner === pone ? 1 : 2);
  const owner = (side: Side) => side ? 'Computer’s' : 'Your';
  return [{name: `${owner(pone)} hand`, cards: s.original[pone]}, {name: `${owner(s.dealer)} hand`, cards: s.original[s.dealer]}, {name: `${owner(s.dealer)} crib`, cards: s.crib, crib: true}]
    .filter(({cards}) => cards.length).slice(0, counted).map(hand => ({...hand, items: handItems(hand.cards, s.starter!, hand.crib)}));
}

export function Cribbage({onBack}: {onBack: () => void}) {
  const ask = useConfirm();
  const [s, set] = usePersistentState<State>('arcade:cribbage:v1', start);
  const [chosen, setChosen] = useState<string[]>([]);
  const [refused, setRefused] = useState<string>();
  const discarding = s.phase === 'discard', pegging = s.phase === 'peg', over = !discarding && !pegging, yours = pegging && s.turn === 0;
  const legal = yours ? allowed(s, 0) : [];
  const guide = usePhaseGuide(discarding, discarding, s.round), hand = useBoardFocus(0, s.hands[0].length);

  useEffect(() => {
    if (!pegging || s.turn !== 1) return;
    const timer = setTimeout(() => set(computer), computerDelay(460));
    return () => clearTimeout(timer);
  }, [s, set]);
  useEffect(() => {setRefused(undefined); set(settle);}, [s, set]);

  function choose(id: string) {
    const full = chosen.length === 2 && !chosen.includes(id);
    setRefused(full ? id : undefined);
    if (!full) setChosen(chosen.includes(id) ? chosen.filter(other => other !== id) : [...chosen, id]);
  }
  function play(card: Card, at: number) {
    if (discarding) return choose(card.id);
    if (!yours) return;
    if (!legal.includes(card)) return setRefused(card.id);
    // Nothing is left to focus after the last card.
    if (s.hands[0].length > 1) hand.leave(at, '.crib-hand');
    else guide.board.current?.focus({preventScroll: true});
    set(s => s.turn === 0 ? peg(s, card.id) : s);
  }
  function send() {
    guide.submit();
    set(s => discard(s, chosen));
    setChosen([]);
  }
  function next() {
    guide.reset();
    set(s => start(s.phase === 'match-end' ? [0, 0] : s.scores, (1 - s.dealer) as Side, s.round + 1, s.wins));
    setChosen([]);
    hand.restart();
  }
  const counted = countedHands(s), pegged = ([0, 1] as Side[]).map(side => ({name: side ? 'Computer' : 'You', items: (s.events ?? []).filter(event => event.side === side)}));

  return <main className="arc-game arc-wide crib-game" ref={guide.board} tabIndex={-1}><LearningTip tip={() => cribbageTip(s, chosen)} />
    <CribbageTable opponent="Computer" cardTag={{shown: 'Comp.', spoken: 'computer'}} youDeal={!s.dealer} starter={s.starter} counted={counted} count={s.count}
      crib={discarding ? `${chosen.length} of 2 chosen` : over ? '' : `${s.crib.length} cards, face down`}
      pile={s.shown ?? s.sequence} done={!!s.shown} kept={s.original[0]} playing={pegging && s.turn === 1 && <span aria-hidden="true"><Thinking /></span>}
      phase={over ? undefined : discarding ? 'discard' : 'peg'} hand={s.hands[0]} other={s.hands[1].length} actions canAct={discarding || yours} legal={legal} chosen={chosen}
      focus={hand} area={guide.area} onPlay={play} onSend={send} onGo={() => set(s => go(s))} />
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{statusText(s, refused)}</div>
    {over && <GameAction result={s.winner === null ? 'Hand complete' : s.winner ? 'Computer wins' : 'You win!'} victory={s.winner === 0} detail={s.message}
      className="play arc-action" onClick={next}>{s.phase === 'match-end' ? 'New match' : 'Next hand'}</GameAction>}
    <CribbageScore scores={s.scores} opponent="Computer" round={s.round} />
    {over && <Scoring counted={counted} pegged={pegged} />}
    <GameAction className="arc-secondary" onClick={async () => {if (await ask('Reset Cribbage match?', 'Reset match')) {guide.reset(); set(start()); setChosen([]);}}}>Reset match</GameAction>
  </main>;
}
