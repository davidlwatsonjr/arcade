import {useEffect, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {useConfirm} from '../../components/confirm';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {usePersistentState} from '../../hooks/usePersistentState';
import {usePhaseGuide} from '../../hooks/usePhaseGuide';
import {cribbageTip} from '../../learning/hints';
import {LearningTip} from '../../learning/Learning';
import {allowed, computer, discard, go, handItems, itemText, label, nameCard, peg, pip, points, settle, start, statusText, symbol, type Card, type Item, type Side, type State} from './engine';
import './style.css';

/** The rank is drawn by CSS: the spoken name says "Jack", not "J". */
const Face = ({card}: {card: Card}) =>
  <span className={'ex-face ' + ('HD'.includes(card.suit) ? 'red' : '')} data-label={label(card.rank)}><small>{symbol[card.suit]}</small></span>;
const Faces = ({cards}: {cards: Card[]}) =>
  <span className="crib-faces" role="img" aria-label={cards.map(nameCard).join(', ')}>{cards.map(card => <Face key={card.id} card={card} />)}</span>;
const short = (card: Card) => label(card.rank) + symbol[card.suit];
const Items = ({items}: {items: Item[]}) => <ul>{items.map((item, i) => <li key={i}>{itemText(item)}
  <span className="crib-made" aria-hidden="true"> {item.cards.map(short).join(' ')}</span><span className="sr-only">: {item.cards.map(nameCard).join(', ')}</span></li>)}</ul>;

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

/** Every item that scored this hand, apart from the match score. */
function Scoring({s}: {s: State}) {
  const pegged = ([0, 1] as Side[]).map(side => ({side, items: (s.events ?? []).filter(event => event.side === side)}));
  return <section className="crib-scoring" aria-label="How this hand scored">
    {countedHands(s).map(({name, items}) => <div key={name}><h2>{name} · {points(items)}</h2>
      {items.length ? <Items items={items} /> : <p>Nothing scored.</p>}</div>)}
    {pegged.map(({side, items}) => items.length > 0 && <div key={side}><h2>{side ? 'Computer' : 'You'} pegged · {points(items)}</h2><Items items={items} /></div>)}
  </section>;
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
    if (chosen.length !== 2) return;
    guide.submit();
    set(s => discard(s, chosen));
    setChosen([]);
  }
  const drag = useCardDrag<string>((id, target) => {
    if (target === 'crib' && discarding && !chosen.includes(id)) choose(id);
    if (target === 'peg' && yours) play(s.hands[0].find(card => card.id === id)!, s.hands[0].findIndex(card => card.id === id));
  });
  function next() {
    guide.reset();
    set(s => start(s.phase === 'match-end' ? [0, 0] : s.scores, (1 - s.dealer) as Side, s.round + 1, s.wins));
    setChosen([]);
    hand.restart();
  }
  const pile = s.shown ?? s.sequence, counted = countedHands(s), owner = s.dealer ? 'Computer’s' : 'Your', mustGo = yours && !legal.length;

  return <main className="arc-game arc-wide crib-game" ref={guide.board} tabIndex={-1}><LearningTip tip={() => cribbageTip(s, chosen)} />
    <div className="ex-card-table">
      <div className="crib-top">
        <div><b>Starter</b>{s.starter ? <Faces cards={[s.starter]} /> : <span className="ex-back-card" role="img" aria-label="Not turned yet" />}</div>
        <div {...drag.target('crib', discarding)} className="crib-slot"><b>{owner} crib</b><span>{s.dealer ? 'Computer deals' : 'You deal'}</span>
          <span>{discarding ? `${chosen.length} of 2 chosen` : over ? '' : `${s.crib.length} cards, face down`}</span></div>
      </div>
      {counted.length ? counted.map(({name, cards, items}) => <div className="crib-row" key={name}><b>{name} · {points(items)}</b><Faces cards={cards} /></div>)
        : <div className="crib-pile" {...drag.target('peg', yours)}>
          <h2>Pegging count: {s.count}/31 {pegging && s.turn === 1 && <span aria-hidden="true"><Thinking /></span>}</h2>
          <ol aria-label={s.shown ? 'Cards of the last count' : 'Cards in this count'} data-done={!!s.shown || undefined}>{pile.map(card => {
            const mine = s.original[0].some(({id}) => id === card.id);
            return <li key={card.id} data-mine={mine || undefined}><Faces cards={[card]} /><small aria-hidden="true">{mine ? 'You' : 'Comp.'}</small><span className="sr-only">, {mine ? 'you' : 'computer'}</span></li>;
          })}</ol>
        </div>}
    </div>
    {!over && <div className="phase-decision" ref={guide.area}>
      <h2 className="arc-subtitle">Your cards · Computer has {s.hands[1].length}</h2>
      <div className="ex-card-row crib-hand" ref={hand.board} role="group" aria-label="Your hand">{s.hands[0].map((card, at) => {
        const picked = chosen.includes(card.id), over31 = yours && !legal.includes(card), ready = discarding || yours && !over31;
        return <button type="button" key={card.id} className={'ex-select-card' + (picked ? ' chosen' : '')} {...drag.source(card.id, ready)} {...hand.square(at)}
          aria-label={nameCard(card) + (over31 ? `, would make ${s.count + pip(card)}` : '')} aria-pressed={discarding ? picked : undefined}
          aria-disabled={!ready || undefined} data-over={over31 || undefined} onClick={() => play(card, at)}><Face card={card} /></button>;
      })}</div>
      <div className="crib-action">{discarding ? <button type="button" className="play arc-action" aria-disabled={chosen.length !== 2 || undefined} onClick={send}>Send two to crib</button>
        : <button type="button" className={mustGo ? 'play arc-action' : 'arc-action'} aria-disabled={!mustGo || undefined} onClick={() => {if (mustGo) set(s => go(s));}}>Say Go</button>}</div>
    </div>}
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{statusText(s, refused)}</div>
    {over && <GameAction result={s.winner === null ? 'Hand complete' : s.winner ? 'Computer wins' : 'You win!'} victory={s.winner === 0} detail={s.message}
      className="play arc-action" onClick={next}>{s.phase === 'match-end' ? 'New match' : 'Next hand'}</GameAction>}
    <div className="arc-score">You {s.scores[0]} · Computer {s.scores[1]} · Hand {s.round} · First to 121
      {s.scores.map((score, side) => <span className="crib-track" key={side} aria-hidden="true"><i style={{width: `${Math.min(score / 1.21, 100)}%`}} /></span>)}</div>
    {over ? <Scoring s={s} /> : null}
    <GameAction className="arc-secondary" onClick={async () => {if (await ask('Reset Cribbage match?', 'Reset match')) {guide.reset(); set(start()); setChosen([]);}}}>Reset match</GameAction>
  </main>;
}
