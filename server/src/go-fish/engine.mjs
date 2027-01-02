// The Go Fish rules, shared by solo and matches. Seats are 0 and 1. Cards are drawn from the end of the deck.
export function shuffle(random) {
  const deck = Array.from({ length: 52 }, (_, i) => ({ rank: i % 13 + 1, suit: Math.floor(i / 13) }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

// Lays down every book in a hand, and returns the new ones.
function layBooks(hands, books, seat) {
  const made = [...new Set(hands[seat].map(card => card.rank))].filter(rank => hands[seat].filter(card => card.rank === rank).length === 4);
  hands[seat] = hands[seat].filter(card => !made.includes(card.rank));
  books[seat] = [...books[seat], ...made];
  return made;
}

export function deal(deck) {
  const hands = [deck.slice(0, 7), deck.slice(7, 14)], books = [[], []];
  for (const seat of [0, 1]) layBooks(hands, books, seat);
  return { hands, deck: deck.slice(14), books, turn: 0 };
}

export const hasRank = (table, rank) => table.hands[table.turn].some(card => card.rank === rank);
export const finished = ({ books }) => books[0].length + books[1].length === 13;

export function ask(table, rank) {
  if (finished(table) || !hasRank(table, rank)) return null;
  const seat = table.turn, other = 1 - seat;
  const hands = table.hands.map(hand => [...hand]), books = table.books.map(made => [...made]), deck = [...table.deck];
  const given = hands[other].filter(card => card.rank === rank);
  let drew = null;
  if (given.length) {
    hands[other] = hands[other].filter(card => card.rank !== rank);
    hands[seat].push(...given);
  } else if (deck.length) {
    const card = deck.pop();
    hands[seat].push(card);
    drew = card.rank;
  }
  const made = [seat, other].flatMap(who => layBooks(hands, books, who).map(book => ({ seat: who, rank: book })));
  const refills = [];
  for (const who of [0, 1]) if (!hands[who].length && deck.length) {
    const card = deck.pop();
    hands[who].push(card);
    refills.push({ seat: who, rank: card.rank });
  }
  const again = given.length > 0 || drew === rank;
  return { table: { hands, deck, books, turn: again ? seat : other }, event: { seat, rank, given: given.length, drew, made, refills, again } };
}
