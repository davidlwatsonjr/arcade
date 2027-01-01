import {useEffect, useRef, useState, type ReactNode} from 'react';
import {useConfirm} from '../../components/confirm';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {fits, inOrder, label, meldValid, spoken, spokenGroup, total, type Card, type Side} from './engine';
import './style.css';

type Dragged = {pile: 'stock' | 'discard'} | {card: string};
/** The table as the player on side 0 sees it. */
export type Shown = {
  hand: Card[]; other: number; stock: number; top?: Card; melds: [Card[][], Card[][]];
  drawnId?: string | null;
  /** The card just taken from the discard pile, which cannot be discarded this turn. */
  locked: string | null;
  /** The other hand, once the round is over. */
  shown?: Card[];
  /** The discard pile does not become the stock again after this one. */
  lastStock?: boolean;
};
export type Actions = {
  draw: (from: 'stock' | 'discard') => void; meld: (ids: string[]) => void; layoff: (id: string, side: Side, index: number) => void;
  discard: (id: string) => void; knock: () => void;
};

function Face({card}: {card: Card}) {
  return <span className={'tonk-card' + ('♥♦'.includes(card.suit) ? ' red' : '')} data-label={label(card.rank)}><small>{card.suit}</small></span>;
}

/** What the selected cards can do, or undefined to show what just happened. */
function selectionText({hand, locked}: Shown, picked: Card[], validMeld: boolean, targets: number) {
  if (!picked.length) return;
  const left = total(hand) - total(picked);
  if (validMeld) return `These cards make a meld. Laying them down leaves ${left} points.`;
  if (picked.length > 1) return `${picked.length} cards selected. A meld needs three or more of one rank, or of one suit in a row.`;
  const [card] = picked, name = spoken(card);
  if (card.id === locked) return `You just took the ${name}, so it cannot be discarded this turn.${targets ? ' It fits a marked meld.' : hand.length === 1 ? ' Knock to end the round.' : ''}`;
  return targets ? `The ${name} fits a marked meld. Choose the meld, or discard the card.` : `Discarding the ${name} leaves ${left} points.`;
}

/** The table, your hand and the turn actions, for solo and matches. */
export function TonkTable({game, step, over, ready, position, rival, knockRisk, on, tip, children}: {
  game: Shown;
  /** The step of your own turn. */
  step: 'draw' | 'action' | null; over: boolean;
  /** False while your turn cannot be played, such as offline. */
  ready: boolean;
  /** Changes whenever the table does. */
  position: unknown;
  rival: {name: string; /** In the middle of a sentence. */ inText: string};
  /** What a lost knock costs. */
  knockRisk: string;
  on: Actions;
  /** The learning tip above the table, for solo. */
  tip?: (validMeld: boolean) => ReactNode;
  /** The status below the table. It gets a note about the selected cards, if there is one. */
  children: (note: string | undefined) => ReactNode;
}) {
  const ask = useConfirm(), {other, stock: stockCount, top, melds, drawnId, locked, shown, lastStock} = game;
  const [selected, setSelected] = useState<string[]>([]);
  const [refused, setRefused] = useState('');
  const yours = step !== null, drawing = step === 'draw', acting = step === 'action', canDraw = drawing && ready, canPlay = acting && ready;
  const hand = inOrder(game.hand), picked = hand.filter(card => selected.includes(card.id));
  const validMeld = meldValid(picked), canMeld = canPlay && validMeld, targets = acting && picked.length === 1 ? fits({melds}, picked[0]) : [];
  const canDiscard = canPlay && picked.length === 1 && picked[0].id !== locked;
  const focus = useBoardFocus(0, hand.length);
  const stock = useRef<HTMLButtonElement>(null);
  const focused = useRef(false);
  const latest = useRef({position, ready});
  latest.current = {position, ready};

  useEffect(() => {
    setSelected([]);
    setRefused('');
    // A used card, meld button or replay button leaves the page. Carry its focus to the next step.
    if (!focused.current || document.activeElement !== document.body || over) return;
    if (acting) focus.focus(focus.active);
    else stock.current?.focus({preventScroll: true});
  }, [position]);

  function toggle(card: Card) {
    if (!canPlay) return setRefused(canDraw ? 'Draw a card first.' : '');
    setRefused('');
    setSelected(old => old.includes(card.id) ? old.filter(id => id !== card.id) : [...old, card.id]);
  }
  async function askToKnock() {
    if (!ready || !await ask(`Knock with ${total(hand)} points? ${knockRisk}`, 'Knock')) return;
    // The table can change, or the connection can drop, while the question is open.
    if (latest.current.position === position && latest.current.ready) on.knock();
  }
  const drag = useCardDrag<Dragged>((value, target) => {
    if ('pile' in value) {
      if (canDraw && target === 'hand') on.draw(value.pile);
      return;
    }
    if (!canPlay) return;
    if (target === 'discard') return value.card === locked ? setRefused('You just took that card, so it cannot be discarded this turn.') : on.discard(value.card);
    if (target === 'meld') {
      const ids = selected.includes(value.card) ? selected : [...selected, value.card];
      return meldValid(hand.filter(card => ids.includes(card.id))) ? on.meld(ids) : (setRefused(''), setSelected(ids));
    }
    const [, side, index] = target.split(':');
    if (side) on.layoff(value.card, Number(side) as Side, Number(index));
  });

  return <div className="tonk-play" onFocus={() => {focused.current = true;}} onBlur={event => {if (event.relatedTarget) focused.current = false;}}>
    {tip?.(validMeld)}
    <div className="tonk-table">
      <div className="tonk-opponent"><b><span className="tonk-name">{rival.name}</span> · {shown ? `${total(shown)} points` : `${other} ${other === 1 ? 'card' : 'cards'}`}</b>
        {shown ? <div className="tonk-shown" role="img" aria-label={`${rival.name}’s hand: ${inOrder(shown).map(spoken).join(', ') || 'empty'}`}>{inOrder(shown).map(card => <Face key={card.id} card={card} />)}</div>
          : <div className="tonk-backs" aria-hidden="true">{Array.from({length: Math.min(other, 6)}, (_, i) => <span key={i}>✦</span>)}</div>}</div>
      <div className="tonk-middle" data-ready={canDraw || undefined}>
        <div {...drag.target('discard', canPlay)}><h2>Discard</h2>
          <button type="button" className="tonk-discard" {...drag.source({pile: 'discard'}, canDraw && !!top)} aria-disabled={!canDraw || !top || undefined}
            aria-label={(canDraw ? 'Take discard' : 'Discard pile') + ', ' + (top ? spoken(top) : 'empty')} onClick={() => {if (canDraw) on.draw('discard');}}>{top ? <Face card={top} /> : <span data-label="—" />}</button></div>
        <div><h2>{lastStock ? 'Last stock' : 'Stock'}</h2>
          <button type="button" className="tonk-stock" ref={stock} {...drag.source({pile: 'stock'}, canDraw)} aria-disabled={!canDraw || undefined}
            aria-label={(canDraw ? 'Draw stock' : 'Stock') + `, ${stockCount} ${stockCount === 1 ? 'card' : 'cards'}`} onClick={() => {if (canDraw) on.draw('stock');}}><span data-label="✦" /><small data-label={stockCount} /></button></div>
      </div>
      <div className="tonk-melds">{melds.map((groups, side) => <div key={side}><h3>{side ? `${rival.name} melds` : 'Your melds'}</h3>
        <div className="tonk-groups">{groups.length ? groups.map((group, index) => {
          const cards = group.map(card => label(card.rank) + card.suit).join(' '), name = spokenGroup(group);
          return targets.some(at => at.side === side && at.index === index)
            ? <button type="button" key={index} {...drag.target(`meld:${side}:${index}`, canPlay)} aria-label={`Add the ${spoken(picked[0])} to ${side ? `${rival.inText}’s` : 'your'} meld, ${name}`}
              aria-disabled={!canPlay || undefined} onClick={() => {if (canPlay) on.layoff(picked[0].id, side as Side, index);}} data-label={'+ ' + cards} />
            : <span key={index} role="img" aria-label={name} {...drag.target(`meld:${side}:${index}`, canPlay)}>{cards}</span>;
        }) : <small>None yet</small>}</div></div>)}</div>
    </div>
    <h2 className="arc-subtitle">Your hand · {total(hand)} points</h2>
    <div className="tonk-hand" role="group" aria-label="Your hand" {...drag.target('hand', canDraw)}><div ref={focus.board}>{hand.map((card, i) => <button type="button" key={card.id}
      {...drag.source({card: card.id}, canPlay)} {...focus.square(i)} aria-label={spoken(card) + (card.id === drawnId ? ', new' : '')} aria-pressed={selected.includes(card.id)}
      aria-disabled={!canPlay || undefined} className={selected.includes(card.id) ? 'selected' : ''} onClick={() => toggle(card)}><Face card={card} />{card.id === drawnId && <i data-label="New" />}</button>)}</div></div>
    {!over && <div className="tonk-turn-actions" role="group" aria-label="Turn actions">
      {yours && <b>{drawing ? '1. Draw from a marked pile' : '2. Play cards, then discard'}</b>}
      <div className="tonk-actions">
        {acting && <><span className="tonk-meld-action" {...drag.target('meld')}><button type="button" aria-disabled={!canMeld || undefined}
          onClick={() => canMeld ? on.meld(selected) : ready && setRefused('To lay a meld, select three or more cards of one rank, or of one suit in a row.')}>Lay meld ({picked.length})</button></span>
        <button type="button" aria-disabled={!canDiscard || undefined}
          onClick={() => canDiscard ? on.discard(picked[0].id) : ready && setRefused(picked.length === 1 ? '' : 'Select one card to discard.')}>Discard selected</button></>}
        {yours && <button type="button" className="tonk-knock" aria-disabled={!ready || undefined} onClick={() => void askToKnock()}>Knock ({total(hand)} points)</button>}
      </div>
    </div>}
    {children((ready && refused) || (canPlay && selectionText(game, picked, validMeld, targets.length)) || undefined)}
  </div>;
}
