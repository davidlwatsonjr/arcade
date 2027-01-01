import { hasExactly } from '../pilot/action-shape.mjs';
import { ending, replay } from './engine.mjs';

// A Chess match. Seat 1 is White and starts.
// A turn is {kind: 'move', from, to}, with `promotion` exactly when a pawn reaches the last rank.
// Squares are named as in chess ('e2'), whatever side the board is seen from.
// Only the moves and the result are stored; the position is always rebuilt from the start.
const square = value => typeof value === 'string' && /^[a-h][1-8]$/.test(value);
const toAct = ({ moves }) => moves.length % 2 === 0 ? 1 : 2;

export const chess = {
  create: () => ({ moves: [], result: null }),
  valid: action => (hasExactly(action, 'kind', 'from', 'to') ||
      hasExactly(action, 'kind', 'from', 'to', 'promotion') && ['q', 'r', 'b', 'n'].includes(action.promotion)) &&
    action.kind === 'move' && square(action.from) && square(action.to),
  play(state, seat, { from, to, promotion }) {
    const game = replay(state.moves);
    let played;
    try { played = game.move({ from, to, promotion }); } catch { return null; }
    // chess.js ignores a promotion piece on any other move.
    if (played.promotion !== promotion) return null;
    const reason = ending(game);
    return { moves: [...state.moves, played.san], ...(reason === null ? { result: null } : { result: reason === 'checkmate' ? seat : 'draw', reason }) };
  },
  toAct: state => [toAct(state)],
  outcome: ({ result }) => result,
  // Nothing is hidden. `result` stays null after a resignation, which is not the rules' doing.
  view: state => ({ moves: state.moves, turn: toAct(state), result: state.result, ...(state.reason ? { reason: state.reason } : {}) }),
};
