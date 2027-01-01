import { hasExactly } from '../pilot/action-shape.mjs';
import { colors, deal, drawCard, drawMany, passTurn, playCard } from './engine.mjs';

// An Uno match of one round. Each turn is {kind: 'play', card, color?}, with a color only for a wild card, or
// {kind: 'draw'}, which {kind: 'pass'} may follow. The table counts seats from 0. `last` lists what the latest player
// did since the turn came to them: a skip, reverse or draw card gives that player another turn.
const outcome = ({ hands }) => hands.findIndex(hand => !hand.length) + 1 || null;

export const uno = {
  create: random => ({ ...deal(2, random), last: [] }),
  valid: action => hasExactly(action, 'kind') && ['draw', 'pass'].includes(action.kind) ||
    (hasExactly(action, 'kind', 'card') || hasExactly(action, 'kind', 'card', 'color') && colors.includes(action.color)) &&
      action.kind === 'play' && Number.isInteger(action.card) && action.card >= 0 && action.card < 108,
  play(state, seat, action, random) {
    const { last, ...table } = state;
    const after = (next, event) => ({ ...next, last: [...last[0]?.seat === seat ? last : [], { seat, kind: action.kind, ...event }] });
    if (action.kind === 'pass') {
      const passed = passTurn(table);
      return passed && after({ ...table, ...passed }, {});
    }
    if (action.kind === 'draw') {
      const drawn = drawCard(table, random);
      return drawn && after(drawn.table, { drew: drawn.card ? [drawn.card.id] : [], passed: drawn.table.turn !== table.turn });
    }
    const played = playCard(table, action.card, action.color);
    if (!played || played.card.color !== null && action.color) return null;
    // The last card wins at once, so nobody draws for it.
    const { card, other, penalty } = played, hit = penalty > 0 && !outcome(played.table);
    const next = hit ? { ...played.table, ...drawMany(played.table, other, penalty, random) } : played.table;
    return after(next, { card, color: next.color, ...hit ? { drew: next.hands[other].slice(table.hands[other].length).map(({ id }) => id) } : {} });
  },
  toAct: ({ turn }) => [turn + 1],
  outcome,
  // A card's ID tells which card it is. Only the seat that drew cards gets their IDs; the other gets how many.
  view(state, seat) {
    const last = state.last.map(({ drew, ...event }) => !drew ? event : { ...event, drew: drew.length,
      ...(event.kind === 'draw' ? event.seat : 3 - event.seat) === seat ? { cards: drew } : {} });
    return { turn: state.turn + 1, hand: state.hands[seat - 1], other: state.hands[2 - seat].length, stock: state.stock.length,
      top: state.discard.at(-1), color: state.color, drawnId: state.turn === seat - 1 ? state.drawnId : null, last, result: outcome(state) };
  },
};
