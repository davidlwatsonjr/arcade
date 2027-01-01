import { hasExactly } from '../pilot/action-shape.mjs';
import { blocked, deal, passTurn, pips, place } from './engine.mjs';

// A Dominoes match of one round of Block. Each turn is {kind: 'play', tile, end} or, when no tile fits, {kind: 'pass'}.
// The opening tile goes to the right end. The table counts seats from 0. The 14 tiles that nobody got are not stored.
const ids = new Set(Array.from({ length: 7 }, (_, a) => Array.from({ length: 7 - a }, (_, i) => `${a}-${a + i}`)).flat());

function outcome(state) {
  const empty = state.hands.findIndex(hand => !hand.length), lowest = empty < 0 ? blocked(state) : [empty];
  return lowest && (lowest.length > 1 ? 'draw' : lowest[0] + 1);
}

export const dominoes = {
  create: random => ({ ...deal(2, random), last: null }),
  valid: action => hasExactly(action, 'kind') && action.kind === 'pass' ||
    hasExactly(action, 'kind', 'tile', 'end') && action.kind === 'play' && ids.has(action.tile) && ['left', 'right'].includes(action.end),
  play(state, seat, action) {
    const { last: _, ...table } = state;
    if (action.kind === 'pass') {
      const passed = passTurn(table);
      return passed && { ...table, ...passed, last: { seat, kind: 'pass' } };
    }
    const next = place(table, action.tile, action.end);
    return next && { ...next, last: { seat, kind: 'play', tile: action.tile, end: action.end } };
  },
  toAct: ({ turn }) => [turn + 1],
  outcome,
  // The other hand is only a count, also after the round. Its pips are shown once the round is played out.
  view(state, seat) {
    const result = outcome(state);
    return { turn: state.turn + 1, hand: state.hands[seat - 1], other: state.hands[2 - seat].length, chain: state.chain,
      left: state.left, right: state.right, last: state.last, result, ...result === null ? {} : { pips: state.hands.map(pips) } };
  },
};
