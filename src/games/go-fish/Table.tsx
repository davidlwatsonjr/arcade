import {useEffect, useRef} from 'react';
import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {rankLabel} from './engine';
import './style.css';

const inOrder = (ranks: number[]) => [...ranks].sort((a, b) => a - b);
/** Each rank in a hand with its number of cards, in order. */
export function ranksHeld(ranks: number[]) {
  const counts = new Map<number, number>();
  for (const rank of inOrder(ranks)) counts.set(rank, (counts.get(rank) ?? 0) + 1);
  return [...counts];
}

function Books({name, ranks}: {name: string; ranks: number[]}) {
  return <div className="fish-books"><b>{name} {ranks.length}</b>
    {ranks.length ? <ul aria-label={name}>{inOrder(ranks).map(rank => <li key={rank}>{rankLabel(rank)}</li>)}</ul> : <span>None yet</span>}</div>;
}

/** What the other player asked before, in the same turn. */
export function Earlier({messages}: {messages?: string[]}) {
  return messages?.length ? <section className="fish-earlier" aria-label="Earlier this turn">
    <b>Earlier this turn</b><ol>{messages.map((message, i) => <li key={i}>{message}</li>)}</ol></section> : null;
}

/** The other player, both players' books and your hand. Solo and matches share it. */
export function Table({name, to, cards, stock, books, held, added, yours, hint = true, focus, position, ask}: {
  /** The other player, as a heading and inside a sentence. */
  name: string; to: string; cards: number; stock: number;
  /** Yours, then theirs. */
  books: number[][]; held: [number, number][]; added?: number; yours: boolean; hint?: boolean;
  focus: ReturnType<typeof useBoardFocus>;
  /** Changes whenever the game does. */
  position: unknown; ask: (rank: number) => void;
}) {
  const table = useRef<HTMLElement>(null), handFocused = useRef(false);
  useEffect(() => {
    // A rank leaves with a book or the other player's ask. Its neighbor takes the focus, or the table after the last card.
    if (!handFocused.current || document.activeElement !== document.body) return;
    if (held.length) focus.focus(Math.min(focus.active, held.length - 1));
    else table.current?.focus({preventScroll: true});
  }, [position]);
  const drag = useCardDrag<number>((rank, target) => {if (target === 'ask') ask(rank);});

  return <section className="fish-table" aria-label="Table" tabIndex={-1} ref={table}>
    <div className="arc-info" {...drag.target('ask', yours)}>
      <div className="fish-top">
        <span><b>{name}</b> {cards} {cards === 1 ? 'card' : 'cards'}</span>
        <span><b>Stock</b> {stock || 'empty'}</span>
      </div>
      <Books name={`${name}’s books`} ranks={books[1]} />
    </div>
    <div className="arc-info">
      <Books name="Your books" ranks={books[0]} />
      <h2>Your hand</h2>
      <div className="fish-cards" role="group" aria-label="Your ranks" ref={focus.board}
        onFocus={() => {handFocused.current = true;}} onBlur={event => {if (event.relatedTarget) handFocused.current = false;}}>
        {held.map(([rank, count], i) => <button type="button" className={'fish-rank' + (rank === added ? ' new' : '')} key={rank}
          {...drag.source(rank, yours)} {...focus.square(i)} aria-disabled={!yours || undefined} onClick={() => {if (yours) ask(rank);}}
          aria-label={`Ask for ${rankLabel(rank)}, ${count} in hand${rank === added ? ', just received' : ''}`}>
          {rankLabel(rank)}<small aria-hidden="true">×{count}</small>{rank === added && <i data-label="New" />}
        </button>)}
      </div>
      {hint && <p className="card-drop-hint">Choose a rank to ask for it, or drag it to {to}.</p>}
    </div>
  </section>;
}
