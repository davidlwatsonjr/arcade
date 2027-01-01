import {useEffect, useRef, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {useConfirm} from '../../components/confirm';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {hasGameInProgress} from '../../lobby/progress';
import {computerStep, discardCard, draw, fits, fresh, inOrder, knock, label, layoff, meld, meldValid, newRound, spoken, spokenGroup, total, type Card, type Side, type State} from './engine';
import './style.css';

type Dragged = {pile: 'stock' | 'discard'} | {card: string};

function Face({card}: {card: Card}) {
  return <span className={'tonk-card' + ('♥♦'.includes(card.suit) ? ' red' : '')} data-label={label(card.rank)}><small>{card.suit}</small></span>;
}

function tip(s: State, validMeld: boolean) {
  if (s.phase === 'round-end') return 'Review the remaining hand totals before starting a new round.';
  if (s.turn) return null;
  if (s.phase === 'draw') return 'Draw from stock or take the visible discard if it helps form a set or same-suit run.';
  return validMeld ? 'Lay down your selected meld. This removes points from your hand.'
    : 'Look for a set of equal ranks or a same-suit run of at least three cards. Otherwise discard an unneeded high-value card.';
}

/** What the selected cards can do, or undefined to show what just happened. */
function selectionText(s: State, picked: Card[], validMeld: boolean, targets: number) {
  if (!picked.length) return;
  const left = total(s.hands[0]) - total(picked);
  if (validMeld) return `These cards make a meld. Laying them down leaves ${left} points.`;
  if (picked.length > 1) return `${picked.length} cards selected. A meld needs three or more of one rank, or of one suit in a row.`;
  const [card] = picked, name = spoken(card);
  if (card.id === s.drawnDiscardId) return `You just took the ${name}, so it cannot be discarded this turn.${targets ? ' It fits a marked meld.' : s.hands[0].length === 1 ? ' Knock to end the round.' : ''}`;
  return targets ? `The ${name} fits a marked meld. Choose the meld, or discard the card.` : `Discarding the ${name} leaves ${left} points.`;
}

export function Tonk({onBack: _}: {onBack: () => void}) {
  const confirm = useConfirm();
  const [s, set] = usePersistentState<State>('arcade:tonk:v1', fresh);
  const [selected, setSelected] = useState<string[]>([]);
  const [refused, setRefused] = useState('');
  const over = s.phase === 'round-end', yours = s.turn === 0 && !over, drawing = yours && s.phase === 'draw', acting = yours && s.phase === 'action';
  const hand = inOrder(s.hands[0]), picked = hand.filter(card => selected.includes(card.id));
  const validMeld = meldValid(picked), targets = acting && picked.length === 1 ? fits(s, picked[0]) : [];
  const canDiscard = acting && picked.length === 1 && picked[0].id !== s.drawnDiscardId;
  const focus = useBoardFocus(0, hand.length);
  const stock = useRef<HTMLButtonElement>(null);
  const focused = useRef(false);

  useEffect(() => {
    if (s.turn !== 1 || over) return;
    const timer = setTimeout(() => set(computerStep), computerDelay(490));
    return () => clearTimeout(timer);
  }, [s, set]);
  useEffect(() => {
    setSelected([]);
    setRefused('');
    // A used card, meld button or replay button leaves the page. Carry its focus to the next step.
    if (!focused.current || document.activeElement !== document.body || over) return;
    if (acting) focus.focus(focus.active);
    else stock.current?.focus({preventScroll: true});
  }, [s]);

  function act(step: (s: State) => State) {
    set(old => old === s ? step(old) : old);
  }
  function toggle(card: Card) {
    if (!acting) return setRefused(drawing ? 'Draw a card first.' : '');
    setRefused('');
    setSelected(old => old.includes(card.id) ? old.filter(id => id !== card.id) : [...old, card.id]);
  }
  const drag = useCardDrag<Dragged>((value, target) => {
    if ('pile' in value) {
      if (drawing && target === 'hand') act(old => draw(old, value.pile));
      return;
    }
    if (!acting) return;
    if (target === 'discard') return value.card === s.drawnDiscardId ? setRefused('You just took that card, so it cannot be discarded this turn.') : act(old => discardCard(old, value.card));
    if (target === 'meld') {
      const ids = selected.includes(value.card) ? selected : [...selected, value.card];
      return meldValid(hand.filter(card => ids.includes(card.id))) ? act(old => meld(old, ids)) : (setRefused(''), setSelected(ids));
    }
    const [, side, index] = target.split(':');
    if (side) act(old => layoff(old, value.card, Number(side) as Side, Number(index)));
  });
  const top = s.discard.at(-1), title = s.winner ? 'Computer wins' : 'You win!';

  return <main className="arc-game arc-wide tonk-game" onFocus={() => {focused.current = true;}} onBlur={event => {if (event.relatedTarget) focused.current = false;}}>
    <LearningTip tip={() => tip(s, validMeld)} />
    {s.turn === 1 && !over && <span aria-hidden="true"><Thinking /></span>}
    <div className="tonk-table">
      <div className="tonk-opponent"><b>Computer · {over ? `${total(s.hands[1])} points` : `${s.hands[1].length} ${s.hands[1].length === 1 ? 'card' : 'cards'}`}</b>
        {over ? <div className="tonk-shown" role="img" aria-label={`Computer’s hand: ${inOrder(s.hands[1]).map(spoken).join(', ') || 'empty'}`}>{inOrder(s.hands[1]).map(card => <Face key={card.id} card={card} />)}</div>
          : <div className="tonk-backs" aria-hidden="true">{s.hands[1].slice(0, 6).map(card => <span key={card.id}>✦</span>)}</div>}</div>
      <div className="tonk-middle" data-ready={drawing || undefined}>
        <div {...drag.target('discard', acting)}><h2>Discard</h2>
          <button type="button" className="tonk-discard" {...drag.source({pile: 'discard'}, drawing && !!top)} aria-disabled={!drawing || !top || undefined}
            aria-label={(drawing ? 'Take discard' : 'Discard pile') + ', ' + (top ? spoken(top) : 'empty')} onClick={() => {if (drawing) act(old => draw(old, 'discard'));}}>{top ? <Face card={top} /> : <span data-label="—" />}</button></div>
        <div><h2>Stock</h2>
          <button type="button" className="tonk-stock" ref={stock} {...drag.source({pile: 'stock'}, drawing)} aria-disabled={!drawing || undefined}
            aria-label={(drawing ? 'Draw stock' : 'Stock') + `, ${s.deck.length} ${s.deck.length === 1 ? 'card' : 'cards'}`} onClick={() => {if (drawing) act(old => draw(old, 'stock'));}}><span data-label="✦" /><small data-label={s.deck.length} /></button></div>
      </div>
      <div className="tonk-melds">{s.melds.map((groups, side) => <div key={side}><h3>{side ? 'Computer melds' : 'Your melds'}</h3>
        <div className="tonk-groups">{groups.length ? groups.map((group, index) => {
          const cards = group.map(card => label(card.rank) + card.suit).join(' '), name = spokenGroup(group);
          return targets.some(at => at.side === side && at.index === index)
            ? <button type="button" key={index} {...drag.target(`meld:${side}:${index}`, acting)} aria-label={`Add the ${spoken(picked[0])} to ${side ? 'the computer’s' : 'your'} meld, ${name}`}
              onClick={() => act(old => layoff(old, picked[0].id, side as Side, index))} data-label={'+ ' + cards} />
            : <span key={index} role="img" aria-label={name} {...drag.target(`meld:${side}:${index}`, acting)}>{cards}</span>;
        }) : <small>None yet</small>}</div></div>)}</div>
    </div>
    <h2 className="arc-subtitle">Your hand · {total(hand)} points</h2>
    <div className="tonk-hand" role="group" aria-label="Your hand" {...drag.target('hand', drawing)}><div ref={focus.board}>{hand.map((card, i) => <button type="button" key={card.id}
      {...drag.source({card: card.id}, acting)} {...focus.square(i)} aria-label={spoken(card) + (card.id === s.drawnId ? ', new' : '')} aria-pressed={selected.includes(card.id)}
      aria-disabled={!acting || undefined} className={selected.includes(card.id) ? 'selected' : ''} onClick={() => toggle(card)}><Face card={card} />{card.id === s.drawnId && <i data-label="New" />}</button>)}</div></div>
    {!over && <div className="tonk-turn-actions" role="group" aria-label="Turn actions">
      {yours && <b>{drawing ? '1. Draw from a marked pile' : '2. Play cards, then discard'}</b>}
      <div className="tonk-actions">
        {acting && <><span className="tonk-meld-action" {...drag.target('meld')}><button type="button" aria-disabled={!validMeld || undefined}
          onClick={() => validMeld ? act(old => meld(old, selected)) : setRefused('To lay a meld, select three or more cards of one rank, or of one suit in a row.')}>Lay meld ({picked.length})</button></span>
        <button type="button" aria-disabled={!canDiscard || undefined}
          onClick={() => canDiscard ? act(old => discardCard(old, picked[0].id)) : setRefused(picked.length === 1 ? '' : 'Select one card to discard.')}>Discard selected</button></>}
        {yours && <button type="button" className="tonk-knock" onClick={async () => {
          if (await confirm(`Knock with ${total(hand)} points? The opponent wins double if their total is equal or lower.`, 'Knock')) act(knock);
        }}>Knock ({total(hand)} points)</button>}
      </div>
    </div>}
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{refused || acting && selectionText(s, picked, validMeld, targets.length) || s.message}</div>
    <GameAction key={s.round} inProgress={hasGameInProgress('tonk', s)} result={over && title} victory={s.winner === 0} detail={over ? s.message : undefined} className="play arc-action" onClick={() => set(newRound)}>New round</GameAction>
    <div className="arc-score">Round {s.round} · Your points {s.scores[0]} · Computer points {s.scores[1]}</div>
    <GameAction className="arc-secondary" onClick={async () => {if (await confirm('Reset Tonk game and cumulative points?', 'Reset game')) set(fresh());}}>Reset game and scores</GameAction>
  </main>;
}
