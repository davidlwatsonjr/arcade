import { hasExactly } from '../pilot/action-shape.mjs';
import { byKey, canMove, fresh, moveChecker } from './engine.mjs';

// A Chinese Checkers match. Seat 1 is side 0 and starts. A turn is {kind: 'move', from, to}, with the same
// hole names for both seats. A player without a legal move is skipped, so the same seat moves again.
const outcome = ({ winner }) => winner === null ? null : winner + 1;

export const chineseCheckers = {
  create: fresh,
  valid: action => hasExactly(action, 'kind', 'from', 'to') && action.kind === 'move' && byKey.has(action.from) && byKey.has(action.to),
  play(state, seat, { from, to }) {
    const next = moveChecker(state, from, to);
    if (next === state) return null;
    // The player who moved can always move back, so they are never stuck too.
    const skipped = next.winner === null && !canMove(next);
    return { ...next, turn: skipped ? state.turn : next.turn, last: { ...next.last, skipped } };
  },
  toAct: ({ turn }) => [turn + 1],
  outcome,
  // Nothing is hidden. `result` stays null after a resignation, which is not the rules' doing.
  view({ pieces, turn, last, ...state }) {
    return { pieces, turn: turn + 1, last: last ? { seat: last.side + 1, path: last.path, skipped: last.skipped } : null, result: outcome(state) };
  },
};
