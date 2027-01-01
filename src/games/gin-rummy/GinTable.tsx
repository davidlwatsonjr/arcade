import {useMemo, type ReactNode} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {useProfileState} from '../../hooks/useProfileState';
import {arrange, byRank, deadwood, deadwoodWithout, label, nameCard, type Arrangement, type Card} from './engine';

type Pile = 'stock' | 'discard';
type DragValue = {kind: Pile} | {kind: 'card'; id: string};

export const useHandOrder = () => useProfileState<'melds' | 'rank'>('arcade:gin-rummy:order', 'melds');

/** The rank is drawn by CSS: the spoken name says "Jack", not "J". */
const Face = ({card}: {card: Card}) =>
  <span className={'ex-face ' + (card.suit === '♥' || card.suit === '♦' ? 'red' : '')} data-label={label(card.rank)}><small>{card.suit}</small></span>;

/** One hand after the round, split the way it was scored. `discard` is the card that ended the round. */
export function Shown({name, hand: {melds, deadwood, points, layoffs}, discard}: {name: string; hand: Arrangement & {layoffs: Card[]}; discard?: Card}) {
  const groups = [...melds.map(cards => ({kind: 'Meld', cards})), {kind: 'Laid off', cards: layoffs}, {kind: 'Deadwood', cards: deadwood}, {kind: 'Discard', cards: discard ? [discard] : []}];
  return <section className="gin-shown">
    <h2>{name} · {points} deadwood</h2>
    <div>{groups.filter(({cards}) => cards.length).map(({kind, cards}) => <div key={cards[0].id} data-kind={kind} role="group" aria-label={`${kind}: ${cards.map(nameCard).join(', ')}`}>
      <small aria-hidden="true">{kind}</small><span aria-hidden="true">{cards.map(card => <Face key={card.id} card={card} />)}</span>
    </div>)}</div>
  </section>;
}

/** The piles, your hand and its actions while a round is played, for solo and matches. */
export function GinTable({opponent, playing, other, hand, stock, top, phase, over, takenId, drawnId, piles, order, selectedId, onSelect, onDraw, onDiscard}: {
  opponent: string; playing?: ReactNode; other: number; hand: Card[]; stock: number; top?: Card | null;
  /** What you can do now. Undefined while you cannot act. */
  phase?: 'draw' | 'discard';
  over?: boolean; takenId?: string | null; drawnId?: string | null;
  piles: ReturnType<typeof useBoardFocus>; order: 'melds' | 'rank';
  selectedId?: string; onSelect: (id?: string) => void; onDraw: (source: Pile) => void; onDiscard: (id: string, knock: boolean) => void;
}) {
  const drawing = phase === 'draw', choosing = phase === 'discard';
  const cards = useBoardFocus(0, hand.length);
  const groups = useMemo(() => {
    if (order === 'rank') return [{meld: false, cards: [...hand].sort(byRank)}];
    const {melds, deadwood} = arrange(hand);
    return [...melds.map(cards => ({meld: true, cards})), {meld: false, cards: deadwood}].filter(({cards}) => cards.length);
  }, [hand, order]);
  const selected = choosing ? hand.find(card => card.id === selectedId) : undefined;
  const mayDiscard = !!selected && selected.id !== takenId, mayKnock = mayDiscard && deadwoodWithout(hand, selected.id) <= 10;
  const drag = useCardDrag<DragValue>((value, target) => {
    if (value.kind !== 'card') {if (drawing && target === 'hand') onDraw(value.kind);}
    else if (!choosing) return;
    // An illegal knock selects the card instead, so the message says why.
    else if (target === 'knock' && deadwoodWithout(hand, value.id) > 10) onSelect(value.id);
    else if (target === 'discard' || target === 'knock') onDiscard(value.id, target === 'knock');
  });

  let at = 0;
  const cardButton = (card: Card) => {
    const isNew = card.id === (takenId ?? drawnId), taken = isNew && !!takenId;
    return <button type="button" key={card.id} className={'ex-select-card' + (selected === card ? ' chosen' : '')} {...drag.source({kind: 'card', id: card.id}, choosing && !taken)}
      {...cards.square(at++)} aria-label={nameCard(card) + (taken ? ', just taken' : isNew ? ', just drawn' : '')} aria-pressed={selected === card}
      aria-disabled={!choosing || undefined} data-taken={taken || undefined} onClick={() => {if (choosing) onSelect(selectedId === card.id ? undefined : card.id);}}>
      <Face card={card} />{isNew && <i data-label={taken ? 'Taken' : 'New'} />}
    </button>;
  };
  const action = (label: string, ready: boolean, knock: boolean) =>
    <button type="button" aria-disabled={!ready || undefined} onClick={() => {if (ready) onDiscard(selected!.id, knock);}}>{label}</button>;

  return <>
    <div className="ex-card-table">
      <h2><span className="gin-backs" aria-hidden="true">{Array.from({length: Math.min(5, other)}, (_, at) => <span className="ex-back-card" key={at} />)}</span>
        {opponent} · {other} cards {playing}</h2>
      <div className="ex-center-row" ref={piles.board} data-ready={drawing || undefined}>
        <div><b>Stock</b><button type="button" className="ex-back-card" {...drag.source({kind: 'stock'}, drawing && stock > 0)} aria-disabled={!drawing || undefined}
          aria-label={`Draw stock · ${stock} cards`} onClick={() => {if (drawing) onDraw('stock');}}>{stock} ✦</button></div>
        <div {...drag.target('discard', choosing)}><b>Discard</b><button type="button" {...drag.source({kind: 'discard'}, drawing && !!top)} aria-disabled={!drawing || !top || undefined}
          aria-label={top ? `Take discard: ${nameCard(top)}` : 'Discard pile is empty'} onClick={() => {if (drawing && top) onDraw('discard');}}>{top && <Face card={top} />}</button></div>
      </div></div>
    <h2 className="arc-subtitle">Your hand · {deadwood(hand)} deadwood</h2>
    <div className="gin-hand" ref={cards.board} role="group" aria-label="Your hand" {...drag.target('hand', drawing)}>
      {groups.map(({meld, cards}) => meld ? <div className="gin-meld" role="group" aria-label="Meld" key={cards[0].id}>{cards.map(cardButton)}</div> : cards.map(cardButton))}
    </div>
    {!over && <div className="ex-actions gin-actions">{action('Discard selected', mayDiscard, false)}<span {...drag.target('knock', choosing)}>{action('Knock', mayKnock, true)}</span></div>}
  </>;
}
