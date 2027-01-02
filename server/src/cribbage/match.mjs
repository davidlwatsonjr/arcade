import { hasExactly } from '../pilot/action-shape.mjs';
import { deal, discard, go, handItems, peg } from './engine.mjs';

// A Cribbage match to 121. In each hand both seats first send {kind: 'discard', cards} once, in either order.
// Then each turn is {kind: 'peg', card} or {kind: 'go'}, and {kind: 'next', round} deals the next hand.
// The table counts its two sides from 0, also in steps and events. `given` has the cards each side sent to the crib.
// `news` has every step of the latest player since the turn came to them. `finished` is the latest hand that was played out.
const over = state => state.phase === 'round-end' || state.phase === 'match-end';
const outcome = state => state.winner === null ? null : state.winner + 1;
const begin = hand => ({ ...hand, given: [[], []], news: { seat: null, steps: [] }, finished: null });

// Only what was counted is listed: a match can end before the crib is turned over.
function finishedHand({ round, dealer, starter, original, crib, counted, events = [] }, news) {
  const hands = [[1 - dealer, original[1 - dealer]], [dealer, original[dealer]], [dealer, crib]].slice(0, counted)
    .map(([side, cards], at) => ({ side, cards, items: handItems(cards, starter, at === 2) }));
  return { round, dealer: dealer + 1, starter, hands, events, news };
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
    const { steps, ...hand } = next, { news } = state, given = [...state.given];
    if (action.kind === 'discard') given[seat - 1] = state.hands[seat - 1].filter(({ id }) => action.cards.includes(id));
    const turn = [...news.seat === seat ? news.steps : [], ...steps];
    return { ...hand, given, news: { seat, steps: turn }, finished: over(hand) ? finishedHand(hand, turn) : state.finished };
  },
  toAct: state => state.phase === 'discard' ? [1, 2].filter(seat => state.hands[seat - 1].length === 6) : over(state) ? [1, 2] : [state.turn + 1],
  outcome,
  // While a hand is played, the other player's cards are shown only as a number. Cards on the table are public, and `finished` shows what was counted.
  view(state, seat) {
    const { round, phase, scores, dealer, starter, count, sequence, shown, events, news, finished } = state;
    return { round, phase, scores, dealer: dealer + 1, turn: phase === 'peg' ? state.turn + 1 : 0, hand: state.hands[seat - 1], other: state.hands[2 - seat].length,
      kept: state.original[seat - 1], given: state.given[seat - 1], starter, count, sequence, shown: shown ?? null, events: events ?? [], news: news.steps, finished, result: outcome(state) };
  },
};
