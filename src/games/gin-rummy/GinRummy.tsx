import {useEffect, useMemo, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {useConfirm} from '../../components/confirm';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {LearningTip} from '../../learning/Learning';
import {GameSetupChoice} from '../../settings/GameSettings';
import {arrange, byRank, computer, deadwood, deadwoodAfter, discardCard, draw, label, nameCard, start, statusText, type Card, type State} from './engine';
import './style.css';

type DragValue = {kind: 'stock' | 'discard'} | {kind: 'card'; id: string};

/** The rank is drawn by CSS: the spoken name says "Jack", not "J". */
const Face = ({card}: {card: Card}) =>
  <span className={'ex-face ' + (card.suit === '♥' || card.suit === '♦' ? 'red' : '')} data-label={label(card.rank)}><small>{card.suit}</small></span>;

function tip(s: State) {
  if (s.phase === 'round-end') return 'Review both deadwood totals before the next round.';
  if (s.turn === 1) return null;
  if (s.phase === 'draw') return 'Check the top discard for a set or same-suit run with your cards. Otherwise draw from the stock.';
  const [best] = s.hands[0].filter(card => card.id !== s.takenId).map(card => ({card, left: deadwoodAfter(s, card.id)})).sort((a, b) => a.left - b.left);
  if (!best) return 'Choose a legal discard.';
  return `Consider discarding ${label(best.card.rank)}${best.card.suit}. This leaves ${best.left} deadwood points. `
    + (best.left <= 10 ? 'You can also consider knocking.' : 'Keep working toward ten or fewer deadwood points.');
}

/** One hand after the round, split the way it was scored. */
function Shown({s, side}: {s: State; side: 0 | 1}) {
  const {knock} = s;
  const {melds, deadwood, points} = !knock ? arrange(s.hands[side]) : knock.side === side ? knock.knocker : knock.defender;
  const groups = [...melds.map(cards => ({name: 'Meld', cards})), {name: 'Laid off', cards: knock && knock.side !== side ? knock.defender.layoffs : []}, {name: 'Deadwood', cards: deadwood}];
  return <section className="gin-shown">
    <h2>{side ? 'Computer' : 'You'} · {points} deadwood</h2>
    <div>{groups.filter(({cards}) => cards.length).map(({name, cards}) => <div key={cards[0].id} data-kind={name} role="group" aria-label={`${name}: ${cards.map(nameCard).join(', ')}`}>
      <small aria-hidden="true">{name}</small><span aria-hidden="true">{cards.map(card => <Face key={card.id} card={card} />)}</span>
    </div>)}</div>
  </section>;
}

export function GinRummy({onBack}: {onBack: () => void}) {
  const ask = useConfirm();
  const [s, set] = usePersistentState<State>('arcade:gin-rummy:v1', start);
  const [order, setOrder] = useProfileState<'melds' | 'rank'>('arcade:gin-rummy:order', 'melds');
  const [selectedId, setSelectedId] = useState<string>();
  const over = s.phase === 'round-end', yours = s.turn === 0 && !over, drawing = yours && s.phase === 'draw', choosing = yours && s.phase === 'discard';
  const hand = s.hands[0], top = s.discard.at(-1);
  const table = useBoardFocus(0), cards = useBoardFocus(0, hand.length);

  useEffect(() => {
    if (s.turn !== 1 || over) return;
    const timer = setTimeout(() => set(computer), computerDelay(450));
    return () => clearTimeout(timer);
  }, [s, set]);
  useEffect(() => {if (!choosing) setSelectedId(undefined);}, [choosing]);

  const groups = useMemo(() => {
    if (order === 'rank') return [{meld: false, cards: [...hand].sort(byRank)}];
    const {melds, deadwood} = arrange(hand);
    return [...melds.map(cards => ({meld: true, cards})), {meld: false, cards: deadwood}].filter(({cards}) => cards.length);
  }, [hand, order]);
  const selected = choosing ? hand.find(card => card.id === selectedId) : undefined;
  const mayDiscard = !!selected && selected.id !== s.takenId, mayKnock = mayDiscard && deadwoodAfter(s, selected.id) <= 10;

  const take = (source: 'stock' | 'discard') => set(s => s.turn === 0 ? draw(s, source) : s);
  const give = (id: string, knock: boolean) => {set(s => s.turn === 0 ? discardCard(s, id, knock) : s); setSelectedId(undefined);};
  const drag = useCardDrag<DragValue>((value, target) => {
    if (!yours) return;
    if (value.kind !== 'card') {if (target === 'hand') take(value.kind);}
    // An illegal knock selects the card instead, so the message says why.
    else if (target === 'knock' && deadwoodAfter(s, value.id) > 10) setSelectedId(value.id);
    else if (target === 'discard' || target === 'knock') give(value.id, target === 'knock');
  });

  let at = 0;
  const cardButton = (card: Card) => {
    const isNew = choosing && card.id === (s.takenId ?? s.drawnId), taken = isNew && !!s.takenId;
    return <button type="button" key={card.id} className={'ex-select-card' + (selected === card ? ' chosen' : '')} {...drag.source({kind: 'card', id: card.id}, choosing && !taken)}
      {...cards.square(at++)} aria-label={nameCard(card) + (taken ? ', just taken' : isNew ? ', just drawn' : '')} aria-pressed={selected === card}
      aria-disabled={!choosing || undefined} data-taken={taken || undefined} onClick={() => {if (choosing) setSelectedId(id => id === card.id ? undefined : card.id);}}>
      <Face card={card} />{isNew && <i data-label={taken ? 'Taken' : 'New'} />}
    </button>;
  };
  const action = (label: string, ready: boolean, knock: boolean) =>
    <button type="button" aria-disabled={!ready || undefined} onClick={() => {if (ready) give(selected!.id, knock);}}>{label}</button>;

  return <main className="arc-game arc-wide gin-game"><LearningTip tip={() => tip(s)} />
    <GameSetupChoice label="Hand order" value={order} options={[{value: 'melds', label: 'Melds together'}, {value: 'rank', label: 'By rank'}]} onChange={setOrder} />
    <div className="ex-card-table">{over ? <><Shown s={s} side={1} /><Shown s={s} side={0} /></> : <>
      <h2><span className="gin-backs" aria-hidden="true">{s.hands[1].slice(0, 5).map(card => <span className="ex-back-card" key={card.id} />)}</span>
        Computer · {s.hands[1].length} cards {s.turn === 1 && <span aria-hidden="true"><Thinking /></span>}</h2>
      <div className="ex-center-row" ref={table.board} data-ready={drawing || undefined}>
        <div><b>Stock</b><button type="button" className="ex-back-card" {...drag.source({kind: 'stock'}, drawing && s.stock.length > 0)} aria-disabled={!drawing || undefined}
          aria-label={`Draw stock · ${s.stock.length} cards`} onClick={() => {if (drawing) take('stock');}}>{s.stock.length} ✦</button></div>
        <div {...drag.target('discard', choosing)}><b>Discard</b><button type="button" {...drag.source({kind: 'discard'}, drawing && !!top)} aria-disabled={!drawing || !top || undefined}
          aria-label={top ? `Take discard: ${nameCard(top)}` : 'Discard pile is empty'} onClick={() => {if (drawing) take('discard');}}>{top && <Face card={top} />}</button></div>
      </div></>}</div>
    {!over && <><h2 className="arc-subtitle">Your hand · {deadwood(hand)} deadwood</h2>
      <div className="gin-hand" ref={cards.board} role="group" aria-label="Your hand" {...drag.target('hand', drawing)}>
        {groups.map(({meld, cards}) => meld ? <div className="gin-meld" role="group" aria-label="Meld" key={cards[0].id}>{cards.map(cardButton)}</div> : cards.map(cardButton))}
      </div>
      <div className="ex-actions gin-actions">{action('Discard selected', mayDiscard, false)}<span {...drag.target('knock', choosing)}>{action('Knock', mayKnock, true)}</span></div></>}
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{statusText(s, selected?.id)}</div>
    {over && <GameAction result={s.winner === 0 ? 'You win!' : s.winner === 1 ? 'Computer wins' : 'No points'} victory={s.winner === 0} detail={s.message}
      className="play arc-action" onClick={() => {set(s => start(s.scores, s.round + 1)); table.restart();}}>Next round</GameAction>}
    <div className="arc-score">Round {s.round} · Your score {s.scores[0]} · Computer {s.scores[1]}</div>
    <GameAction className="arc-secondary" onClick={async () => {if (await ask('Reset Gin Rummy match?', 'Reset match')) set(start());}}>Reset match</GameAction>
  </main>;
}
