import { hasExactly } from '../pilot/action-shape.mjs';
import { apply, die, flip, flipMove, fresh, options, rollDice } from './engine.mjs';

// A Backgammon match of one game, without a doubling cube. Seat 1 is side 0.
// A turn is {kind: 'roll'} and then {kind: 'move', steps} with every move of the turn. Each player counts points from
// their own side, where their checkers move down to 0. Only the server rolls, and only when a roll is due.
// `opening` has each player's die until they differ. The starter plays those two dice. `last` is the latest complete turn.
const point = at => Number.isInteger(at) && at >= 0 && at < 24;
const step = move => hasExactly(move, 'from', 'to', 'die') && (point(move.from) || move.from === 'bar') && (point(move.to) || move.to === 'off') &&
  Number.isInteger(move.die) && move.die >= 1 && move.die <= 6;
const outcome = ({ winner }) => winner === null ? null : winner + 1;
const place = ({ board, bar, off }) => ({ board, bar, off });

// The turn goes to the other side, with what this one did.
const pass = (state, before, moves) => ({ ...state, turn: 1 - before.turn, dice: [], rolled: false,
  last: { side: before.turn, dice: before.dice, before: place(before), moves } });

export const backgammon = {
  create(random) {
    const opening = [];
    do opening.push([die(random), die(random)]); while (opening.at(-1)[0] === opening.at(-1)[1]);
    const dice = opening.at(-1);
    return { ...fresh(), turn: dice[0] > dice[1] ? 0 : 1, dice: [...dice], rolled: true, opening, last: null };
  },
  valid: action => hasExactly(action, 'kind') && action.kind === 'roll' ||
    hasExactly(action, 'kind', 'steps') && action.kind === 'move' && Array.isArray(action.steps) && action.steps.length > 0 && action.steps.length <= 4 &&
      Array.from(action.steps).every(step),
  play(state, seat, { kind, steps }, random) {
    if (kind === 'roll') {
      if (state.rolled) return null;
      const rolled = { ...state, dice: rollDice(random), rolled: true };
      // Without a legal move the turn passes at once.
      return options(rolled).length ? rolled : pass(rolled, rolled, []);
    }
    if (!state.rolled) return null;
    const moves = seat === 1 ? steps : steps.map(flipMove);
    let next = state;
    for (const move of moves) {
      if (!options(next).some(({ from, to, die }) => from === move.from && to === move.to && die === move.die)) return null;
      next = apply(next, move);
    }
    // A turn cannot stop while another move is possible.
    return options(next).length ? null : pass(next, state, moves);
  },
  toAct: ({ turn }) => [turn + 1],
  outcome,
  // Nothing is hidden. Everything is shown from the player's own side: their number comes first and their checkers are
  // positive. `result` stays null after a resignation, which is not the rules' doing.
  view({ turn, dice, opening, last, ...state }, seat) {
    const own = seat === 1 ? place : flip, pair = list => seat === 1 ? list : [...list].reverse();
    return { ...own(state), turn: turn + 1, dice, opening: opening.map(pair), result: outcome(state),
      last: last && { seat: last.side + 1, dice: last.dice, before: own(last.before), moves: seat === 1 ? last.moves : last.moves.map(flipMove) } };
  },
};
