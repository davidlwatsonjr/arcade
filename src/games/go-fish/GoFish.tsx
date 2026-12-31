import {useEffect, useRef} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {ask, computerTurn, fresh, rankLabel, rankName, type State} from './engine';
import './style.css';

const inOrder = (ranks: number[]) => [...ranks].sort((a, b) => a - b);

function tip(s: State, held: [number, number][]) {
  if (s.phase === 'done') return 'Review the books collected and start another game.';
  if (s.turn) return null;
  const [rank] = [...held].sort((a, b) => b[1] - a[1])[0];
  return `Consider asking for ${rankName(rank)}. You hold this rank, and collecting four completes a book.`;
}

function Books({name, ranks}: {name: string; ranks: number[]}) {
  return <div className="fish-books"><b>{name} {ranks.length}</b>
    {ranks.length ? <ul aria-label={name}>{inOrder(ranks).map(rank => <li key={rank}>{rankLabel(rank)}</li>)}</ul> : <span>None yet</span>}</div>;
}

export function GoFish({onBack: _}: {onBack: () => void}) {
  const [s, set] = usePersistentState<State>('arcade:go-fish:v1', fresh);
  const over = s.phase === 'done', yours = !over && s.turn === 0;
  const counts = new Map<number, number>();
  for (const {rank} of s.hands[0]) counts.set(rank, (counts.get(rank) ?? 0) + 1);
  const held = [...counts].sort((a, b) => a[0] - b[0]);
  const focus = useBoardFocus(0, held.length);
  const table = useRef<HTMLElement>(null);
  const handFocused = useRef(false);

  useEffect(() => {
    if (over || s.turn !== 1) return;
    const timer = setTimeout(() => set(old => computerTurn(old)), computerDelay(550));
    return () => clearTimeout(timer);
  }, [s, set]);
  useEffect(() => {
    // A rank leaves with a book or the computer's ask. Its neighbor takes the focus, or the table after the last card.
    if (!handFocused.current || document.activeElement !== document.body) return;
    if (held.length) focus.focus(Math.min(focus.active, held.length - 1));
    else table.current?.focus({preventScroll: true});
  }, [s]);

  function choose(rank: number) {
    if (yours) set(old => old === s ? ask(old, rank) : old);
  }
  const drag = useCardDrag<number>((rank, target) => {if (target === 'ask') choose(rank);});
  const [won, lost] = s.books.map(books => books.length), asker = s.again ? s.turn : 1 - s.turn;

  return <main className="arc-game fish-game"><LearningTip tip={() => tip(s, held)} />
    {!over && s.turn === 1 && <span aria-hidden="true"><Thinking /></span>}
    <section className="fish-table" aria-label="Table" tabIndex={-1} ref={table}>
      <div className="arc-info" {...drag.target('ask', yours)}>
        <div className="fish-top">
          <span><b>Computer</b> {s.hands[1].length} {s.hands[1].length === 1 ? 'card' : 'cards'}</span>
          <span><b>Stock</b> {s.deck.length || 'empty'}</span>
        </div>
        <Books name="Computer’s books" ranks={s.books[1]} />
      </div>
      <div className="arc-info">
        <Books name="Your books" ranks={s.books[0]} />
        <h2>Your hand</h2>
        <div className="fish-cards" role="group" aria-label="Your ranks" ref={focus.board}
          onFocus={() => {handFocused.current = true;}} onBlur={event => {if (event.relatedTarget) handFocused.current = false;}}>
          {held.map(([rank, count], i) => <button type="button" className={'fish-rank' + (rank === s.added ? ' new' : '')} key={rank}
            {...drag.source(rank, yours)} {...focus.square(i)} aria-disabled={!yours || undefined} onClick={() => choose(rank)}
            aria-label={`Ask for ${rankLabel(rank)}, ${count} in hand${rank === s.added ? ', just received' : ''}`}>
            {rankLabel(rank)}<small aria-hidden="true">×{count}</small>{rank === s.added && <i data-label="New" />}
          </button>)}
        </div>
        {!over && <p className="card-drop-hint">Choose a rank to ask for it, or drag it to the computer.</p>}
      </div>
    </section>
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{s.message}</div>
    <GameAction inProgress={s.round > 1} result={over && (won > lost ? 'You win!' : 'Computer wins')} victory={won > lost}
      detail={over ? `Books: you ${won}, computer ${lost}.` : undefined} className="arc-secondary"
      onClick={() => {set(fresh()); focus.restart();}}>New game</GameAction>
    {asker === 1 && !!s.earlier?.length && <section className="fish-earlier" aria-label="Earlier this turn">
      <b>Earlier this turn</b><ol>{s.earlier.map((message, i) => <li key={i}>{message}</li>)}</ol></section>}
    <div className="arc-score">Your books: {won} · Computer books: {lost} · Stock: {s.deck.length}</div>
  </main>;
}
