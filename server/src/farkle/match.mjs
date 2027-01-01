import { hasExactly } from '../pilot/action-shape.mjs';
import { bank, fresh, keep, roll } from './engine.mjs';

// A Farkle match. Seat 1 is side 0 and starts. A turn is any number of {kind: 'roll'} and
// {kind: 'keep', dice}, with positions in the current roll, until a farkle or {kind: 'bank'} ends it.
// `last` is what just happened while no dice are on the table: the points kept, banked or lost, and a losing roll.
const outcome = ({ winner }) => winner === null ? null : winner + 1;
const positions = dice => Array.isArray(dice) && dice.length > 0 && dice.length <= 6 && new Set(dice).size === dice.length &&
  dice.every(i => Number.isInteger(i) && i >= 0 && i < 6);

function act(state, action, random) {
  if (action.kind === 'roll') return roll(state, random);
  return action.kind === 'bank' ? bank(state) : keep(state, action.dice);
}

export const farkle = {
  create: () => ({ ...fresh(), last: null }),
  valid: action => hasExactly(action, 'kind') && ['roll', 'bank'].includes(action.kind) ||
    hasExactly(action, 'kind', 'dice') && action.kind === 'keep' && positions(action.dice),
  play(state, seat, action, random) {
    const next = act(state, action, random);
    if (next === state) return null;
    const { kind } = action;
    const last = kind === 'keep' ? { kind, seat, points: next.unbanked - state.unbanked }
      : kind === 'bank' ? { kind, seat, points: state.unbanked }
        : next.lost ? { kind: 'farkle', seat, points: next.lost.points, dice: next.lost.dice } : null;
    return { ...next, last };
  },
  toAct: ({ turn }) => [turn + 1],
  outcome,
  // Nothing is hidden: the next roll does not exist until it is asked for. `result` stays null after a resignation.
  view: state => ({ score: state.score, turn: state.turn + 1, dice: state.dice, kept: state.kept, unbanked: state.unbanked, last: state.last, result: outcome(state) }),
};
