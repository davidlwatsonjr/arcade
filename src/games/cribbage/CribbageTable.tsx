import type {ReactNode, RefObject} from 'react';
import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {itemText, label, nameCard, pip, points, symbol, type Card, type Item} from './engine';

/** The rank is drawn by CSS: the spoken name says "Jack", not "J". */
const Face = ({card}: {card: Card}) =>
  <span className={'ex-face ' + ('HD'.includes(card.suit) ? 'red' : '')} data-label={label(card.rank)}><small>{symbol[card.suit]}</small></span>;
const Faces = ({cards}: {cards: Card[]}) =>
  <span className="crib-faces" role="img" aria-label={cards.map(nameCard).join(', ')}>{cards.map(card => <Face key={card.id} card={card} />)}</span>;
const Short = ({cards}: {cards: Card[]}) => <><span aria-hidden="true">{cards.map(card => label(card.rank) + symbol[card.suit]).join(' ')}</span><span className="sr-only">{cards.map(nameCard).join(', ')}</span></>;
const Items = ({items}: {items: Item[]}) => <ul>{items.map((item, i) => <li key={i}>{itemText(item)}<span className="sr-only">:</span> <span className="crib-made"><Short cards={item.cards} /></span></li>)}</ul>;

/** A hand or crib that was counted. */
export type Counted = {name: string; cards: Card[]; items: Item[]};
export const CountedRows = ({starter, counted}: {starter?: Card; counted: Counted[]}) => <>
  {starter && <div className="crib-row"><b>Starter</b><Faces cards={[starter]} /></div>}{counted.map(({name, cards, items}) =>
  <div className="crib-row" key={name}><b>{name} · {points(items)}</b><Faces cards={cards} /></div>)}</>;

/** Every item that scored in a hand, apart from the match score. */
export function Scoring({counted, pegged}: {counted: Counted[]; pegged: {name: string; items: Item[]}[]}) {
  return <section className="crib-scoring" aria-label="How this hand scored">
    {counted.map(({name, items}) => <div key={name}><h2>{name} · {points(items)}</h2>
      {items.length ? <Items items={items} /> : <p>Nothing scored.</p>}</div>)}
    {pegged.map(({name, items}) => items.length > 0 && <div key={name}><h2>{name} pegged · {points(items)}</h2><Items items={items} /></div>)}
  </section>;
}

/** The starter, crib, pegging count and your hand, for solo and matches. */
export function CribbageTable({opponent, cardTag = {shown: opponent, spoken: opponent}, youDeal, starter, crib, sent, counted, count, pile, done, kept, playing, phase, hand, other, actions, canAct, legal, chosen, focus, area, onPlay, onSend, onGo}: {
  /** The opponent's name at the start of a phrase, and below a card on the table. */
  opponent: string; cardTag?: {shown: string; spoken: string};
  youDeal: boolean; starter: Card | null;
  /** What the crib holds, in words, and the cards you sent there. */
  crib: string; sent?: Card[];
  counted: Counted[]; count: number;
  /** The cards on the table. `done` when their count has ended. `kept` tells which are yours. */
  pile: Card[]; done: boolean; kept: Card[];
  playing?: ReactNode;
  /** Undefined once the hand is over, and then your cards are not shown. */
  phase?: 'discard' | 'peg';
  hand: Card[]; other: number;
  /** False when nobody can act any more. */
  actions: boolean;
  /** True while you can act, in any phase. `legal` has the cards you can play. */
  canAct: boolean; legal: Card[]; chosen: string[];
  focus: ReturnType<typeof useBoardFocus>; area?: RefObject<HTMLDivElement | null>;
  onPlay: (card: Card, at: number) => void; onSend: () => void; onGo: () => void;
}) {
  const discarding = canAct && phase === 'discard', pegging = canAct && phase === 'peg';
  const mayGo = pegging && !legal.length, maySend = discarding && chosen.length === 2;
  const drag = useCardDrag<string>((id, target) => {
    const at = hand.findIndex(card => card.id === id);
    if (at >= 0 && (target === 'crib' && discarding && !chosen.includes(id) || target === 'peg' && pegging)) onPlay(hand[at], at);
  });
  return <>
    <div className="ex-card-table">
      <div className="crib-top">
        <div><b>Starter</b>{starter ? <Faces cards={[starter]} /> : <span className="ex-back-card" role="img" aria-label="Not turned yet" />}</div>
        <div {...drag.target('crib', discarding)} className="crib-slot"><b>{youDeal ? 'Your' : `${opponent}’s`} crib</b><span>{youDeal ? 'You deal' : `${opponent} deals`}</span>
          <span>{sent ? <>You sent <Short cards={sent} /></> : crib}</span></div>
      </div>
      {counted.length ? <CountedRows counted={counted} /> : <div className="crib-pile" {...drag.target('peg', pegging)}>
        <h2>Pegging count: {count}/31 {playing}</h2>
        <ol aria-label={done ? 'Cards of the last count' : 'Cards in this count'} data-done={done || undefined}>{pile.map(card => {
          const mine = kept.some(({id}) => id === card.id);
          return <li key={card.id} data-mine={mine || undefined}><Faces cards={[card]} /><small aria-hidden="true">{mine ? 'You' : cardTag.shown}</small><span className="sr-only">, {mine ? 'you' : cardTag.spoken}</span></li>;
        })}</ol>
      </div>}
    </div>
    {phase && <div className="phase-decision" ref={area}>
      <h2 className="arc-subtitle">Your cards · {opponent} has {other}</h2>
      <div className="ex-card-row crib-hand" ref={focus.board} role="group" aria-label="Your hand">{hand.map((card, at) => {
        const picked = chosen.includes(card.id), over31 = pegging && !legal.includes(card), ready = discarding || pegging && !over31;
        return <button type="button" key={card.id} className={'ex-select-card' + (picked ? ' chosen' : '')} {...drag.source(card.id, ready)} {...focus.square(at)}
          aria-label={nameCard(card) + (over31 ? `, would make ${count + pip(card)}` : '')} aria-pressed={phase === 'discard' && hand.length === 6 ? picked : undefined}
          aria-disabled={!ready || undefined} data-over={over31 || undefined} onClick={() => {if (canAct) onPlay(card, at);}}><Face card={card} /></button>;
      })}</div>
      {actions && <div className="crib-action">{phase === 'discard' ? <button type="button" className="play arc-action" aria-disabled={!maySend || undefined} onClick={() => {if (maySend) onSend();}}>Send two to crib</button>
        : <button type="button" className={mayGo ? 'play arc-action' : 'arc-action'} aria-disabled={!mayGo || undefined} onClick={() => {if (mayGo) onGo();}}>Say Go</button>}</div>}
    </div>}
  </>;
}

/** The running scores, with a bar for each player. */
export const CribbageScore = ({scores, opponent, round}: {scores: [number, number]; opponent: string; round: number}) =>
  <div className="arc-score">You {scores[0]} · {opponent} {scores[1]} · Hand {round} · First to 121
    {scores.map((score, side) => <span className="crib-track" key={side} aria-hidden="true"><i style={{width: `${Math.min(score / 1.21, 100)}%`}} /></span>)}</div>;
