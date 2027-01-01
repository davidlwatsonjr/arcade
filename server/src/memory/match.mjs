import { hasExactly } from '../pilot/action-shape.mjs';
import { flip, shuffled } from './engine.mjs';

// A Memory match on one board of 24 tiles. Each turn is two times {kind: 'flip', tile}. A pair scores and keeps the
// turn; any other two tiles stay up until the next player's first flip. `pairs` has the tiles each seat won.
const size = 24;

function outcome({ pairs: [first, second] }) {
  if (first.length + second.length < size) return null;
  return first.length === second.length ? 'draw' : first.length > second.length ? 1 : 2;
}

export const memory = {
  create: random => ({ cards: shuffled(size, random), open: [], pairs: [[], []], turn: 1, last: null }),
  valid: action => hasExactly(action, 'kind', 'tile') && action.kind === 'flip' &&
    Number.isInteger(action.tile) && action.tile >= 0 && action.tile < size,
  play(state, seat, action) {
    const { cards, pairs } = state, open = state.open.length === 2 ? [] : state.open;
    const flipped = flip({ cards, open, matched: pairs.flat() }, action.tile);
    if (!flipped) return null;
    if (flipped.pair === undefined) return { ...state, open: flipped.open };
    const last = { seat, tiles: flipped.open, pair: flipped.pair };
    return flipped.pair ? { ...state, open: [], pairs: pairs.map((tiles, i) => i === seat - 1 ? [...tiles, ...flipped.open] : tiles), last }
      : { ...state, open: flipped.open, turn: 3 - seat, last };
  },
  toAct: ({ turn }) => [turn],
  outcome,
  // A tile that is face down is null: its symbol must not leave the server, even after a resignation.
  view(state) {
    const up = new Set([...state.open, ...state.pairs.flat()]);
    return { turn: state.turn, tiles: state.cards.map((symbol, tile) => up.has(tile) ? symbol : null), open: state.open,
      pairs: state.pairs, last: state.last, result: outcome(state) };
  },
};
