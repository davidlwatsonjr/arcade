import { hasExactly } from '../pilot/action-shape.mjs';
import { ask, deal, finished, shuffle } from './engine.mjs';

// A Go Fish match. The only action is {kind: 'ask', rank}. The table counts seats from 0. `last` lists the asks of the
// latest player since the turn came to them: a successful ask gives that player another one.
const outcome = state => finished(state) ? state.books[0].length > state.books[1].length ? 1 : 2 : null;

// Only the seat that drew a card gets its rank, unless the player showed it because it was the rank asked for.
const told = (event, viewer) => ({
  seat: event.seat + 1, rank: event.rank, given: event.given, again: event.again,
  drew: event.drew !== null, ...event.drew !== null && (event.seat === viewer || event.again) ? { card: event.drew } : {},
  made: event.made.map(({ seat, rank }) => ({ seat: seat + 1, rank })),
  refills: event.refills.map(({ seat, rank }) => ({ seat: seat + 1, ...seat === viewer ? { card: rank } : {} })),
});

export const goFish = {
  create: random => ({ ...deal(shuffle(random)), last: [] }),
  valid: action => hasExactly(action, 'kind', 'rank') && action.kind === 'ask' && Number.isInteger(action.rank) && action.rank >= 1 && action.rank <= 13,
  play(state, seat, action) {
    const { last, ...table } = state, asked = ask(table, action.rank);
    return asked && { ...asked.table, last: [...last.at(-1)?.again ? last : [], asked.event] };
  },
  toAct: ({ turn }) => [turn + 1],
  outcome,
  // The suits decide nothing, so a hand is only its ranks.
  view: (state, seat) => ({
    turn: state.turn + 1, hand: state.hands[seat - 1].map(({ rank }) => rank).sort((a, b) => a - b), other: state.hands[2 - seat].length,
    stock: state.deck.length, books: state.books, last: state.last.map(event => told(event, seat - 1)), result: outcome(state),
  }),
};
