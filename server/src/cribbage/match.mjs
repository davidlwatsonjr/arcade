import { hasExactly } from '../pilot/action-shape.mjs';
import { deal, discard, go, handItems, peg } from './engine.mjs';

// A Cribbage match to 121. In each deal both seats first send {kind: 'discard', cards} once, in either order.
// Then each turn is {kind: 'peg', card} or {kind: 'go'}, and {kind: 'next', round} starts the next deal.
// The table counts seats from 0, also in `steps` and `events`. `given` has the cards each seat sent to the crib.
// `news` is everything the latest player did since the turn came to them. `finished` is the latest deal that ended.
const over = state => state.phase === 'round-end' || state.phase === 'match-end';
const outcome = state => state.winner === null ? null : state.winner + 1;
const begin = hand => ({ ...hand, given: [[], []], news: { seat: null, steps: [] }, finished: null });

// Only hands that were counted are listed: a match can end before the crib is turned over.
function finishedDeal({ round, dealer, starter, original, crib, counted, events = [], steps }) {
  const hands = [[1 - dealer, original[1 - dealer]], [dealer, original[dealer]], [dealer, crib]].slice(0, counted)
    .map(([side, cards], at) => ({ side, cards, items: handItems(cards, starter, at === 2) }));
  return { round, dealer, starter, hands, events, steps };
}

function act(state, seat, action) {
  if (action.kind === 'discard') return discard(state, seat - 1, action.cards);
  return action.kind === 'peg' ? peg(state, action.card) : go(state);
}

export const cribbage = {
  create: random => begin(deal([0, 0], Math.floor(random() * 2), 1, random)),
  valid: action => hasExactly(action, 'kind', 'cards') && action.kind === 'discard' && Array.isArray(action.cards) && action.cards.length === 2 &&
      action.cards.every(card => typeof card === 'string') ||
    hasExactly(action, 'kind', 'card') && action.kind === 'peg' && typeof action.card === 'string' ||
    hasExactly(action, 'kind') && action.kind === 'go' ||
    hasExactly(action, 'kind', 'round') && action.kind === 'next' && Number.isInteger(action.round) && action.round > 0,
  play(state, seat, action, random) {
    if (action.kind === 'next') {
      if (state.phase !== 'round-end' || action.round !== state.round) return null;
      return { ...begin(deal(state.scores, 1 - state.dealer, state.round + 1, random)), finished: state.finished };
    }
    const next = act(state, seat, action);
    if (!next) return null;
    const { steps, ...hand } = next, { news } = state;
    return { ...hand, given: state.given.map((cards, side) => action.kind === 'discard' && side === seat - 1 ? state.hands[side].filter(({ id }) => action.cards.includes(id)) : cards),
      news: { seat, steps: [...news.seat === seat ? news.steps : [], ...steps] }, finished: over(hand) ? finishedDeal(next) : state.finished };
  },
  toAct: state => state.phase === 'discard' ? [1, 2].filter(seat => state.hands[seat - 1].length === 6) : over(state) ? [1, 2] : [state.turn + 1],
  outcome,
  // The other hand is shown only as a number of cards, and its discard only as done. Cards on the table are public.
  view(state, seat) {
    const { round, phase, scores, dealer, starter, count, sequence, shown, events, news, finished } = state;
    return { round, phase, scores, dealer: dealer + 1, turn: phase === 'peg' ? state.turn + 1 : 0, hand: state.hands[seat - 1], other: state.hands[2 - seat].length,
      kept: state.original[seat - 1], given: state.given[seat - 1], starter, count, sequence, shown: shown ?? null, events: events ?? [], news: news.steps, finished, result: outcome(state) };
  },
};
