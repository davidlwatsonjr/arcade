import { hasExactly } from '../pilot/action-shape.mjs';
import { fresh, play } from './engine.mjs';

// An Ultimate Tic-Tac-Toe match. Seat 1 is X and starts.
// A turn is {kind: 'mark', board, cell}, both numbered 0–8 from top left.
const seatOf = mark => mark === 'X' ? 1 : 2;
const ninth = value => Number.isInteger(value) && value >= 0 && value < 9;
const outcome = ({ winner }) => winner === null || winner === 'draw' ? winner : seatOf(winner);

export const ultimateTicTacToe = {
  create: fresh,
  valid: action => hasExactly(action, 'kind', 'board', 'cell') && action.kind === 'mark' && ninth(action.board) && ninth(action.cell),
  play(state, seat, { board, cell }) {
    const next = play(state, board * 9 + cell);
    return next === state ? null : next;
  },
  toAct: ({ turn }) => [seatOf(turn)],
  outcome,
  // Nothing is hidden. `result` stays null after a resignation, which is not the rules' doing.
  view: state => ({ cells: state.cells, boards: state.boards, target: state.target, turn: seatOf(state.turn), moves: state.moves,
    result: outcome(state), ...(state.last === undefined ? {} : { last: state.last }) }),
};
