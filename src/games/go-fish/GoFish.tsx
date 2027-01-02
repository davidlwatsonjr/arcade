import {useEffect} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {ask, computerTurn, fresh, rankName, type State} from './engine';
import {Earlier, Table, ranksHeld} from './Table';

function tip(s: State, held: [number, number][]) {
  if (s.phase === 'done') return 'Review the books collected and start another game.';
  if (s.turn) return null;
  const [rank] = [...held].sort((a, b) => b[1] - a[1])[0];
  return `Consider asking for ${rankName(rank)}. You hold this rank, and collecting four completes a book.`;
}

export function GoFish({onBack: _}: {onBack: () => void}) {
  const [s, set] = usePersistentState<State>('arcade:go-fish:v1', fresh);
  const over = s.phase === 'done', yours = !over && s.turn === 0;
  const held = ranksHeld(s.hands[0].map(card => card.rank));
  const focus = useBoardFocus(0, held.length);

  useEffect(() => {
    if (over || s.turn !== 1) return;
    const timer = setTimeout(() => set(old => computerTurn(old)), computerDelay(550));
    return () => clearTimeout(timer);
  }, [s, set]);

  const [won, lost] = s.books.map(books => books.length), asker = s.again ? s.turn : 1 - s.turn;

  return <main className="arc-game fish-game"><LearningTip tip={() => tip(s, held)} />
    {!over && s.turn === 1 && <span aria-hidden="true"><Thinking /></span>}
    <Table name="Computer" to="the computer" cards={s.hands[1].length} stock={s.deck.length} books={s.books} held={held} added={s.added} yours={yours} hint={!over}
      focus={focus} position={s} ask={rank => {if (yours) set(old => old === s ? ask(old, rank) : old);}} />
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{s.message}</div>
    <GameAction inProgress={s.round > 1} result={over && (won > lost ? 'You win!' : 'Computer wins')} victory={won > lost}
      detail={over ? s.message : undefined} className="arc-secondary"
      onClick={() => {set(fresh()); focus.restart();}}>New game</GameAction>
    {asker === 1 && <Earlier messages={s.earlier} />}
    <div className="arc-score">Your books: {won} · Computer books: {lost} · Stock: {s.deck.length}</div>
  </main>;
}
