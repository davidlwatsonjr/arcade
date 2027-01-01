import {useState} from 'react';
import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {movesFor, type Move, type Play, type Square} from '../../../server/src/checkers/engine.mjs';
import './style.css';

/** Everything here sees the game from one player's side: their pieces are positive and start at the bottom. */
export const same = (a: Square | null | undefined, b: Square) => !!a && a[0] === b[0] && a[1] === b[1];
export const place = ([r, c]: Square) => `row ${r + 1}, column ${c + 1}`;

/** What the other side is called. */
export type Rival = 'computer' | 'opponent';

/** Why the game ended. Null while it goes on. */
export function endReason({finished, drawn, board}: Pick<Play, 'finished' | 'drawn' | 'board'>, rival: Rival) {
  if (!finished) return null;
  if (finished === 'draw') return drawn === 'moves' ? '40 moves each with no capture or uncrowned move.' : 'The same position came up three times.';
  const loser = finished === -1 ? 'You have' : rival === 'computer' ? 'The computer has' : 'Your opponent has';
  return `${loser} no ${board.flat().some(piece => Math.sign(piece) === -finished) ? 'legal move' : 'pieces left'}.`;
}

/** What the player can do now, and what the rival just did. */
export function turnNote({last, forced}: Play, {note, mustCapture}: ReturnType<typeof useChoice>, rival: Rival, yourTurn: string) {
  if (note) return note;
  if (forced) return 'Keep jumping with the same piece.';
  const who = rival === 'computer' ? 'Computer' : 'Opponent';
  const reply = last?.side !== -1 ? '' : last.captured.length
    ? `${who} captured ${last.captured.length === 1 ? 'a piece' : last.captured.length + ' pieces'}. `
    : `${who} moved to ${place(last.path[last.path.length - 1])}. `;
  return reply + (mustCapture ? 'You must capture.' : yourTurn);
}

/** The player's selection, for as long as the position stays the same. `move` gets one step or jump at a time. */
export function useChoice({board, forced, last}: Play, yours: boolean, move: (move: Move) => void) {
  const at = JSON.stringify([board, last]);
  const [choice, setChoice] = useState<{at: string; picked: Square | null; note: string}>({at, picked: null, note: ''});
  const {picked, note} = choice.at === at ? choice : {picked: null, note: ''};
  const legal = movesFor(board, 1, forced ?? undefined);
  const mustCapture = yours && !!legal[0]?.capture;
  // A jump chain belongs to one piece, so it stays selected without another tap.
  const selected = yours ? forced ?? picked : null;
  const show = (square: Square | null, text = '') => setChoice({at, picked: square, note: text});

  function choose(square: Square) {
    if (!yours) return;
    const step = legal.find(m => same(selected, m.from) && same(m.to, square));
    if (step) {move(step); show(null); return;}
    if (legal.some(m => same(m.from, square))) {show(square); return;}
    if (forced) {show(picked, 'Keep jumping with the selected piece.'); return;}
    if (board[square[0]][square[1]] > 0) {
      show(picked, mustCapture ? 'You must capture. Choose a piece marked with an arrow.' : 'That piece has no open square to move to.');
      return;
    }
    show(null);
  }
  return {legal, mustCapture, selected, note: yours ? note : '', choose, clear: () => show(null)};
}

export function Board({game: {board, last}, yours, choice: {legal, mustCapture, selected, choose}, focus, rival}: {
  game: Play; yours: boolean; choice: ReturnType<typeof useChoice>; focus: ReturnType<typeof useBoardFocus>; rival: Rival;
}) {
  return <div ref={focus.board} className="checkers-grid" role="group" aria-label="Checkers board. Use the arrow keys to move between squares.">
    {board.map((row, r) => row.map((piece, c) => {
      const square: Square = [r, c], dark = (r + c) % 2 === 1, own = piece > 0, king = Math.abs(piece) === 2;
      const chosen = same(selected, square);
      const target = !!selected && legal.some(m => same(m.from, selected) && same(m.to, square));
      const must = mustCapture && !chosen && legal.some(m => same(m.from, square));
      const moved = !!last?.path.some(p => same(p, square)), taken = !piece && !!last?.captured.some(p => same(p, square));
      const name = [`Row ${r + 1} column ${c + 1}`, piece ? (own ? 'your' : rival) + (king ? ' king' : ' checker') : dark ? 'empty' : 'light square',
        target && 'legal destination', must && 'must capture', taken ? 'piece captured here' : moved && 'last move'].filter(Boolean).join(', ');
      return <button type="button" key={r + '-' + c} aria-label={name} aria-pressed={own && yours ? chosen : undefined}
        className={['check-cell', dark && 'dark', chosen && 'chosen', target && 'target', must && 'must', moved && 'moved', taken && 'taken'].filter(Boolean).join(' ')}
        {...focus.square(r * 8 + c)} aria-disabled={!dark || !yours || undefined}
        onClick={() => {focus.setActive(r * 8 + c); if (dark) choose(square);}}>
        {piece !== 0 && <span className={'checker ' + (own ? 'purple' : 'red') + (king ? ' king' : '')}>{king && <b>♛</b>}{own ? '●' : '×'}</span>}
      </button>;
    }))}
  </div>;
}
