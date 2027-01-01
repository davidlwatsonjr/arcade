import { hasExactly } from '../pilot/action-shape.mjs';
import { categories, choose, fresh, roll, total } from './engine.mjs';

// A Yahtzee match: two scorecards and one set of dice, which belongs to the seat in `turn`.
// Seat 1 starts. {kind: 'roll', held} rolls every die that is not held, and {kind: 'score', category} ends the turn.
// `last` is the latest score, with the dice it was made with, since the next turn starts with empty dice.
const newTurn = () => { const { dice, held, rolls } = fresh(); return { dice, held, rolls }; };
const full = scores => Object.keys(scores).length === categories.length;

function outcome({ cards }) {
  if (!cards.every(({ scores }) => full(scores))) return null;
  const [first, second] = cards.map(total);
  return first === second ? 'draw' : first > second ? 1 : 2;
}

export const yahtzee = {
  create: () => ({ turn: 1, ...newTurn(), cards: [{ scores: {} }, { scores: {} }], last: null }),
  valid: action => hasExactly(action, 'kind', 'held') && action.kind === 'roll' && Array.isArray(action.held) &&
      action.held.length === 5 && action.held.every(value => typeof value === 'boolean') ||
    hasExactly(action, 'kind', 'category') && action.kind === 'score' && categories.includes(action.category),
  play(state, seat, action, random) {
    const { dice, rolls, cards } = state, { scores } = cards[seat - 1], game = { ...fresh(), dice, rolls, scores };
    if (action.kind === 'roll') {
      // Before the first roll there is nothing to hold.
      if (!rolls && action.held.includes(true)) return null;
      const held = [...action.held], next = roll({ ...game, held }, random);
      return next.rolls === rolls ? null : { ...state, dice: next.dice, held, rolls: next.rolls };
    }
    const next = choose(game, action.category);
    if (next === game) return null;
    return { turn: 3 - seat, ...newTurn(), cards: cards.map((card, i) => i === seat - 1 ? { scores: next.scores } : card),
      last: { seat, category: action.category, dice } };
  },
  toAct: ({ turn }) => [turn],
  outcome,
  // Nothing is hidden: the next roll does not exist until it is asked for. `result` stays null after a resignation.
  view: state => ({ turn: state.turn, dice: state.dice, held: state.held, rolls: state.rolls, cards: state.cards, last: state.last, result: outcome(state) }),
};
