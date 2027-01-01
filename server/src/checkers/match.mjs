import { hasExactly } from '../pilot/action-shape.mjs';
import { playTurn, start } from './engine.mjs';

// A Checkers match. Seat 1 is side 1, which starts at the bottom of the board and moves first.
// A turn is one action with every square the piece visits: {kind: 'move', path: [from, to, …]}.
const seatOf = side => side === 1 ? 1 : 2;
const square = value => Array.isArray(value) && value.length === 2 &&
  value.every(part => Number.isInteger(part) && part >= 0 && part < 8);
const outcome = ({ finished }) => finished === 0 ? null : finished === 'draw' ? 'draw' : seatOf(finished);

export const checkers = {
  create: start,
  // Twelve pieces can be captured at most, so thirteen squares.
  valid: action => hasExactly(action, 'kind', 'path') && action.kind === 'move' && Array.isArray(action.path) &&
    action.path.length >= 2 && action.path.length <= 13 && action.path.every(square),
  play: (state, seat, action) => playTurn(state, action.path),
  toAct: ({ turn }) => [seatOf(turn)],
  outcome,
  // Nothing is hidden. `result` stays null after a resignation, which is not the rules' doing.
  view: state => ({ board: state.board, turn: seatOf(state.turn), result: outcome(state),
    ...(state.drawn ? { drawn: state.drawn } : {}),
    ...(state.last ? { last: { seat: seatOf(state.last.side), path: state.last.path, captured: state.last.captured } } : {}) }),
};
