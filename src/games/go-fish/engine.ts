export type Card = {rank: number; suit: number};
export type Seat = 0 | 1;
export type State = {
  hands: Card[][]; deck: Card[]; books: number[][]; turn: Seat; phase: 'playing' | 'done'; message: string; round: number;
  /** The rank you just received. */
  added?: number;
  /** The last ask earned another one, so the next message belongs to the same turn. */
  again?: boolean;
  /** What happened before `message` in the same turn. */
  earlier?: string[];
};

export const rankLabel = (rank: number) => ({1: 'A', 11: 'J', 12: 'Q', 13: 'K'})[rank] ?? String(rank);
const word = (rank: number) => ({1: 'ace', 11: 'jack', 12: 'queen', 13: 'king'})[rank] ?? String(rank);
export const rankName = (rank: number) => word(rank) + 's';
const one = (rank: number) => (rank === 1 || rank === 8 ? 'an ' : 'a ') + word(rank);

export function shuffle(random = Math.random): Card[] {
  const deck = Array.from({length: 52}, (_, i) => ({rank: i % 13 + 1, suit: Math.floor(i / 13)}));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

/** Lays down every book in a hand, and returns the new ones. */
function layBooks(hands: Card[][], books: number[][], seat: number) {
  const made = [...new Set(hands[seat].map(card => card.rank))].filter(rank => hands[seat].filter(card => card.rank === rank).length === 4);
  hands[seat] = hands[seat].filter(card => !made.includes(card.rank));
  books[seat] = [...books[seat], ...made];
  return made;
}

export function fresh(random = Math.random, deck = shuffle(random)): State {
  const hands = [deck.slice(0, 7), deck.slice(7, 14)], books: number[][] = [[], []];
  const dealt = [0, 1].flatMap(seat => layBooks(hands, books, seat).map(rank => `${seat ? 'The computer was' : 'You were'} dealt a book of ${rankName(rank)}. `));
  return {hands, deck: deck.slice(14), books, turn: 0, phase: 'playing', message: dealt.join('') + 'Ask the computer for a rank you hold.', round: 1};
}

export const hasRank = (s: State, rank: number) => s.hands[s.turn].some(card => card.rank === rank);
export const ask = (s: State, rank: number): State => s.phase === 'playing' && s.turn === 0 && hasRank(s, rank) ? request(s, rank) : s;

function request(s: State, rank: number): State {
  const seat = s.turn, other = (1 - seat) as Seat, you = seat === 0;
  const hands = s.hands.map(hand => [...hand]), books = s.books.map(made => [...made]), deck = [...s.deck];
  const said = [`${you ? 'You' : 'The computer'} asked for ${rankName(rank)}.`];
  const given = hands[other].filter(card => card.rank === rank);
  let again = given.length > 0, added: number | undefined, next = '';
  if (again) {
    hands[other] = hands[other].filter(card => card.rank !== rank);
    hands[seat].push(...given);
    if (you) added = rank;
    said.push(you ? `The computer gave you ${given.length}.` : `You gave it ${given.length}.`);
  } else {
    const card = deck.pop();
    if (card) {
      hands[seat].push(card);
      again = card.rank === rank;
      if (you) added = card.rank;
      // The computer's card stays hidden, unless it earns another ask.
      const drew = you || again ? one(card.rank) : 'a card';
      said.push(`Go fish! ${you ? 'You' : 'It'} drew ${drew}`);
      next = again ? `, so ${you ? 'ask again' : 'it asks again'}.` : '.';
    } else said.push(`${you ? 'The computer has' : 'You have'} none, and the stock is empty.`);
  }
  const extra: string[] = [];
  for (const who of [seat, other]) for (const made of layBooks(hands, books, who)) extra.push(`That is a book of ${rankName(made)} for ${who ? 'the computer' : 'you'}.`);
  for (const who of [0, 1]) if (!hands[who].length && deck.length) {
    const card = deck.pop()!;
    hands[who].push(card);
    if (!who) added = card.rank;
    const pronoun = you && who ? 'It' : who ? 'The computer' : 'You';
    extra.push(`${pronoun} had no cards left, so ${who ? 'it' : 'you'} drew ${who ? 'one' : one(card.rank)}.`);
  }
  const done = books[0].length + books[1].length === 13, [yours, theirs] = books.map(made => made.length);
  const then = done ? yours > theirs ? `You win, ${yours} books to ${theirs}.` : `The computer wins, ${theirs} books to ${yours}.`
    : again ? you ? 'Ask again.' : 'It asks again.' : you ? 'The computer’s turn.' : 'Your turn.';
  // "You drew a 7, so ask again." needs no other ending, unless something happened in between.
  let message = next && again && !extra.length && !done ? said.join(' ') + next : [said.join(' ') + (next && '.'), ...extra, then].join(' ');
  // A live region stays silent when its text does not change, so a repeated ask has to read differently.
  if (message === s.message) message = message.replace(said[0], said[0].replace('.', ' again.'));
  return {hands, deck, books, turn: again ? seat : other, phase: done ? 'done' : 'playing', message, round: s.round + 1, added, again,
    earlier: s.again ? [...s.earlier ?? [], s.message] : []};
}

export function computerTurn(s: State, random = Math.random): State {
  if (s.phase !== 'playing' || s.turn !== 1) return s;
  const ranks = [...new Set(s.hands[1].map(card => card.rank))];
  return request(s, ranks[Math.floor(random() * ranks.length)]);
}
