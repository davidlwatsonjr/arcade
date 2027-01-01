// Games that exist only in tests. Together they cover what the shared match
// code must support: hidden hands, dice, several actions in one turn, a phase
// where both seats act, several rounds and a deal that ends at once.
// Private values are recognizable strings, so a scan of any output finds a leak.
import { hasExactly } from '../../src/pilot/action-shape.mjs';
import { games } from '../../src/pilot/games.mjs';

const shuffle = (items, random) => {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
};
const replaced = (pair, index, value) => pair.map((item, i) => i === index ? value : item);

// Two rounds. Each turn draws a card, then discards one. The highest card kept wins the round.
function dealHands(round, random, scores, last = null) {
  const deck = shuffle(Array.from({ length: 12 }, (_, i) => `secret-r${round}-${String(i).padStart(2, '0')}`), random);
  return { round, turn: round % 2 === 1 ? 1 : 2, turns: 0, drawn: null, over: false, scores, last,
    hands: [deck.slice(0, 2), deck.slice(2, 4)], stock: deck.slice(4), discards: [] };
}
const hands = {
  create: random => dealHands(1, random, [0, 0]),
  valid: action => hasExactly(action, 'kind') && action.kind === 'draw' ||
    hasExactly(action, 'kind', 'card') && action.kind === 'discard' && typeof action.card === 'string' ||
    hasExactly(action, 'kind', 'round') && action.kind === 'next' && Number.isInteger(action.round) && action.round > 0,
  play(state, seat, action, random) {
    if (state.over) {
      return action.kind === 'next' && action.round === state.round ? dealHands(state.round + 1, random, state.scores, state.last) : null;
    }
    const hand = state.hands[seat - 1];
    if (action.kind === 'draw') {
      if (state.drawn) return null;
      const [card, ...stock] = state.stock;
      return { ...state, stock, drawn: card, hands: replaced(state.hands, seat - 1, [...hand, card]) };
    }
    if (action.kind !== 'discard' || !state.drawn || !hand.includes(action.card)) return null;
    const next = { ...state, drawn: null, turn: 3 - seat, turns: state.turns + 1, discards: [...state.discards, action.card],
      hands: replaced(state.hands, seat - 1, hand.filter(card => card !== action.card)) };
    if (next.turns < 2) return next;
    const [first, second] = next.hands.map(cards => [...cards].sort().at(-1));
    const winner = first > second ? 1 : 2;
    return { ...next, over: true, scores: replaced(state.scores, winner - 1, state.scores[winner - 1] + 1),
      last: { round: state.round, winner, hands: next.hands } };
  },
  toAct: state => state.over ? [1, 2] : [state.turn],
  outcome: state => !state.over || state.round < 2 ? null
    : state.scores[0] === state.scores[1] ? 'draw' : state.scores[0] > state.scores[1] ? 1 : 2,
  view: (state, seat) => ({ round: state.round, over: state.over, scores: state.scores, last: state.last, discards: state.discards,
    hand: state.hands[seat - 1], opponentCount: state.hands[2 - seat].length, stockCount: state.stock.length,
    drawn: state.turn === seat ? state.drawn : null }),
};

// Up to three rolls in a turn, then bank their sum. First to 20 wins.
const dice = {
  create: () => ({ turn: 1, rolls: [], totals: [0, 0] }),
  valid: action => hasExactly(action, 'kind') && ['roll', 'bank'].includes(action.kind),
  play(state, seat, action, random) {
    if (action.kind === 'roll') return state.rolls.length < 3 ? { ...state, rolls: [...state.rolls, Math.floor(random() * 6) + 1] } : null;
    if (!state.rolls.length) return null;
    return { turn: 3 - seat, rolls: [], totals: replaced(state.totals, seat - 1, state.totals[seat - 1] + state.rolls.reduce((a, b) => a + b)) };
  },
  toAct: state => [state.turn],
  outcome: state => state.totals[0] >= 20 ? 1 : state.totals[1] >= 20 ? 2 : null,
  view: ({ turn, rolls, totals }) => ({ turn, rolls, totals }),
};

// Both seats hide a spot in either order, then take turns guessing. A player
// still choosing may also wave, which keeps both of them able to act.
const spots = {
  create: () => ({ spots: [null, null], waves: [0, 0], turn: 1, guesses: [], winner: null }),
  valid: action => hasExactly(action, 'kind') && action.kind === 'wave' ||
    hasExactly(action, 'kind', 'spot') && ['hide', 'guess'].includes(action.kind) && typeof action.spot === 'string' && action.spot.length <= 40,
  play(state, seat, action) {
    const hiding = state.spots.includes(null);
    if (action.kind === 'wave') return hiding ? { ...state, waves: replaced(state.waves, seat - 1, state.waves[seat - 1] + 1) } : null;
    if (hiding) return action.kind === 'hide' ? { ...state, spots: replaced(state.spots, seat - 1, action.spot) } : null;
    if (action.kind !== 'guess') return null;
    return { ...state, turn: 3 - seat, guesses: [...state.guesses, action.spot], winner: state.spots[2 - seat] === action.spot ? seat : null };
  },
  toAct: state => state.spots.includes(null) ? [1, 2].filter(seat => state.spots[seat - 1] === null) : [state.turn],
  outcome: state => state.winner,
  view: (state, seat, ended) => ({ mine: state.spots[seat - 1], opponentReady: state.spots[2 - seat] !== null, waves: state.waves,
    guesses: state.guesses, ...(ended ? { spots: state.spots } : {}) }),
};

// Every round starts with both seats choosing. The higher total after two rounds wins.
const picks = {
  create: () => ({ round: 1, picks: [null, null], totals: [0, 0] }),
  valid: action => hasExactly(action, 'kind', 'value') && action.kind === 'pick' && Number.isInteger(action.value) ||
    hasExactly(action, 'kind', 'round') && action.kind === 'next' && Number.isInteger(action.round),
  play(state, seat, action) {
    if (!state.picks.includes(null)) {
      return action.kind === 'next' && action.round === state.round ? { ...state, round: state.round + 1, picks: [null, null] } : null;
    }
    if (action.kind !== 'pick') return null;
    return { ...state, picks: replaced(state.picks, seat - 1, action.value), totals: replaced(state.totals, seat - 1, state.totals[seat - 1] + action.value) };
  },
  toAct: state => state.picks.includes(null) ? [1, 2].filter(seat => state.picks[seat - 1] === null) : [1, 2],
  outcome: state => state.round < 2 || state.picks.includes(null) ? null
    : state.totals[0] === state.totals[1] ? 'draw' : state.totals[0] > state.totals[1] ? 1 : 2,
  view: (state, seat) => ({ round: state.round, mine: state.picks[seat - 1], ready: state.picks[2 - seat] !== null }),
};

// The deal itself decides the winner.
const instant = {
  create: random => ({ hands: shuffle(['secret-low', 'secret-high'], random) }),
  valid: () => false,
  play: () => null,
  toAct: () => [],
  outcome: state => state.hands[0] === 'secret-high' ? 1 : 2,
  view: (state, seat, ended) => ended ? { hands: state.hands } : { hand: state.hands[seat - 1] },
};

export const testGames = { 'test-hands': hands, 'test-dice': dice, 'test-spots': spots, 'test-picks': picks, 'test-instant': instant };
export function registerTestGames() {
  for (const [game, rules] of Object.entries(testGames)) games.set(game, rules);
}
export function removeTestGames() {
  for (const game of Object.keys(testGames)) games.delete(game);
}
