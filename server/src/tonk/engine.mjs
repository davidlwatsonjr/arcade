// The Tonk rules for two players, shared by the solo game and matches. engine.d.mts has the types.
// Hands and melds belong to side 0 and side 1. Each caller decides how a round that ended is settled.
const suits = ['♠', '♥', '♦', '♣'];
export const unshuffled = () => suits.flatMap(suit => Array.from({ length: 13 }, (_, i) => ({ id: suit + (i + 1), rank: i + 1, suit })));
export const pip = card => Math.min(card.rank, 10);
export const total = cards => cards.reduce((sum, card) => sum + pip(card), 0);
export const inOrder = cards => [...cards].sort((a, b) => a.rank - b.rank || a.suit.localeCompare(b.suit));

export function shuffle(random, cards = unshuffled()) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function meldValid(cards) {
  if (cards.length < 3 || new Set(cards.map(card => card.id)).size !== cards.length) return false;
  if (cards.every(card => card.rank === cards[0].rank)) return true;
  const ranks = cards.map(card => card.rank).sort((a, b) => a - b);
  return cards.every(card => card.suit === cards[0].suit) && ranks.every((rank, i) => i === 0 || rank === ranks[i - 1] + 1);
}
export const fits = (s, card) => [0, 1].flatMap(side =>
  s.melds[side].flatMap((group, index) => meldValid([...group, card]) ? [{ side, index }] : []));

export function deal(random) {
  const deck = shuffle(random), hands = [deck.splice(-5), deck.splice(-5)], discard = [deck.pop()];
  return { hands, deck, discard, melds: [[], []], turn: 0, phase: 'draw', drawnDiscardId: null };
}
export const naturals = hands => hands.map(hand => total(hand) === 50);

// An empty stock is made again from the discard pile, except its top card.
export function drawCard(s, from, random) {
  if (s.phase !== 'draw') return null;
  let deck = [...s.deck], discard = [...s.discard], { reshuffles } = s;
  if (from === 'stock' && !deck.length) {
    if (discard.length <= 1) return { card: null };
    deck = shuffle(random, discard.slice(0, -1));
    discard = discard.slice(-1);
    reshuffles = (reshuffles ?? 0) + 1;
  }
  const card = from === 'stock' ? deck.pop() : discard.pop();
  if (!card) return null;
  const hands = s.hands.map((hand, side) => side === s.turn ? [...hand, card] : [...hand]);
  return { card, table: { ...s, deck, discard, hands, phase: 'action', drawnDiscardId: from === 'discard' ? card.id : null, drawnId: card.id, reshuffles } };
}

const without = (s, ids) => s.hands.map((hand, side) => side === s.turn ? hand.filter(card => !ids.includes(card.id)) : [...hand]);

export function layMeld(s, ids) {
  if (s.phase !== 'action' || new Set(ids).size !== ids.length) return null;
  const cards = s.hands[s.turn].filter(card => ids.includes(card.id));
  if (cards.length !== ids.length || !meldValid(cards)) return null;
  return { cards, table: { ...s, hands: without(s, ids), melds: s.melds.map((groups, side) => side === s.turn ? [...groups, inOrder(cards)] : [...groups]) } };
}
export function layOff(s, id, side, index) {
  const card = s.phase === 'action' && s.hands[s.turn].find(held => held.id === id), group = s.melds[side][index];
  if (!card || !group || !meldValid([...group, card])) return null;
  const melds = s.melds.map(groups => groups.map(cards => [...cards]));
  melds[side][index] = inOrder([...group, card]);
  return { card, table: { ...s, hands: without(s, [id]), melds } };
}

// The turn passes unless this was the last card.
export function discardCard(s, id) {
  const card = s.phase === 'action' && id !== s.drawnDiscardId && s.hands[s.turn].find(held => held.id === id);
  if (!card) return null;
  const table = { ...s, hands: without(s, [id]), discard: [...s.discard, card], drawnDiscardId: null, drawnId: undefined };
  return { card, table: isOut(table) ? table : { ...table, phase: 'draw', turn: 1 - s.turn } };
}

export const isOut = s => !s.hands[s.turn].length;
// A tie goes against the player who knocked.
export const knockWinner = s => total(s.hands[s.turn]) < total(s.hands[1 - s.turn]) ? s.turn : 1 - s.turn;
