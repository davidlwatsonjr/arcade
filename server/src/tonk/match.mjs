import { hasExactly } from '../pilot/action-shape.mjs';
import { deal, discardCard, drawCard, isOut, knockWinner, layMeld, layOff, naturals, total, unshuffled } from './engine.mjs';

// A Tonk match of one round. A turn is {kind: 'draw', from}, then any {kind: 'meld', cards} and {kind: 'layoff', card, seat, meld},
// then {kind: 'discard', card}. {kind: 'knock'} ends the round before or after the draw. The table counts sides from 0.
// `last` lists what the latest player did in their turn, and `end` says why the round ended.
const ids = new Set(unshuffled().map(card => card.id));
const isCard = id => typeof id === 'string' && ids.has(id);
// Two players who only draw and discard could go on forever. When the stock runs out again after this, the lower hand wins.
const maxReshuffles = 3;

const finish = (state, why, winner) => ({ ...state, phase: 'round-end', end: { why, winner } });
const lowest = hands => { const [one, two] = hands.map(total); return one === two ? 'draw' : one < two ? 1 : 2; };
const outcome = ({ end }) => end && end.winner;

export const tonk = {
  create(random) {
    const table = { ...deal(random), turn: random() < .5 ? 0 : 1, last: [], end: null }, [one, two] = naturals(table.hands);
    return one || two ? finish(table, 'natural', one && two ? 'draw' : one ? 1 : 2) : table;
  },
  valid(action) {
    if (hasExactly(action, 'kind')) return action.kind === 'knock';
    if (hasExactly(action, 'kind', 'from')) return action.kind === 'draw' && ['stock', 'discard'].includes(action.from);
    if (hasExactly(action, 'kind', 'card')) return action.kind === 'discard' && isCard(action.card);
    if (hasExactly(action, 'kind', 'cards')) return action.kind === 'meld' && Array.isArray(action.cards) && action.cards.length <= 13 && action.cards.every(isCard);
    return hasExactly(action, 'kind', 'card', 'seat', 'meld') && action.kind === 'layoff' && isCard(action.card) &&
      [1, 2].includes(action.seat) && Number.isInteger(action.meld) && action.meld >= 0;
  },
  play(state, seat, action, random) {
    const { kind } = action;
    const after = (table, event) => ({ ...table, last: [...state.last[0]?.seat === seat ? state.last : [], { seat, kind, ...event }] });
    if (kind === 'knock') return finish(after(state, {}), 'knock', knockWinner(state) + 1);
    if (kind === 'draw') {
      const { from } = action, worn = from === 'stock' && !state.deck.length && state.reshuffles >= maxReshuffles;
      const drawn = worn && state.phase === 'draw' ? { card: null } : drawCard(state, from, random);
      if (!drawn) return null;
      if (!drawn.card) return finish(after(state, { from, card: null }), 'stock', lowest(state.hands));
      return after(drawn.table, { from, card: drawn.card, reshuffled: drawn.table.reshuffles !== state.reshuffles });
    }
    const played = kind === 'meld' ? layMeld(state, action.cards) : kind === 'layoff' ? layOff(state, action.card, action.seat - 1, action.meld) : discardCard(state, action.card);
    if (!played) return null;
    const next = after(played.table, kind === 'meld' ? { cards: played.cards } : kind === 'layoff' ? { card: played.card, to: action.seat } : { card: played.card });
    return isOut({ ...next, turn: seat - 1 }) ? finish(next, 'out', seat) : next;
  },
  toAct: ({ turn }) => [turn + 1],
  outcome,
  // The other hand is a count and a card drawn from the stock is private, until the round was played out.
  // After a resignation they stay private.
  view(state, seat) {
    const { hands, deck, discard, melds, turn, phase, drawnId, drawnDiscardId, reshuffles = 0, end } = state, own = turn === seat - 1;
    const last = state.last.map(({ card, ...event }) => card === undefined || card && event.from === 'stock' && event.seat !== seat ? event : { ...event, card });
    return { turn: turn + 1, phase, hand: hands[seat - 1], other: hands[2 - seat].length, stock: deck.length, top: discard.at(-1) ?? null, melds,
      drawnId: own ? drawnId ?? null : null, locked: own ? drawnDiscardId : null, lastStock: reshuffles >= maxReshuffles, last, result: outcome(state),
      ...end ? { end: { why: end.why, hands, totals: hands.map(total) } } : {} };
  },
};
