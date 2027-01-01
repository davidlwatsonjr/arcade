import { hasExactly } from '../pilot/action-shape.mjs';
import { fresh, owner, sow } from './engine.mjs';

// A Mancala match. Seat 1 is side 0 and starts.
// A turn is {kind: 'sow', pit}. Each player counts their own pits 0–5 from their left.
const outcome = ({ winner }) => winner === null ? null : winner === 2 ? 'draw' : winner + 1;

export const mancala = {
  create: fresh,
  valid: action => hasExactly(action, 'kind', 'pit') && action.kind === 'sow' && Number.isInteger(action.pit) && action.pit >= 0 && action.pit < 6,
  play(state, seat, { pit }) {
    const next = sow(state, (seat - 1) * 7 + pit);
    if (next === state) return null;
    // Only a last seed in the store lets a player sow again. `before` has the pits sown earlier in the same turn.
    const { last } = state, before = last && owner(last.from) === seat - 1 ? [...last.before ?? [], last.from] : [];
    return { ...next, last: { ...next.last, before } };
  },
  toAct: ({ turn }) => [turn + 1],
  outcome,
  // Nothing is hidden. `result` stays null after a resignation, which is not the rules' doing.
  view({ pits, turn, last, ...state }) {
    const { from, seeds, captured, swept, before = [] } = last ?? {};
    return { pits, turn: turn + 1, last: last ? { from, seeds, captured, swept, before } : null, result: outcome(state) };
  },
};
