import * as rules from '../../../server/src/go-fish/engine.mjs';
import type {Card, Table} from '../../../server/src/go-fish/engine.mjs';
// The rules are shared with matches. This file adds the texts and the computer player.
export {hasRank} from '../../../server/src/go-fish/engine.mjs';
export type {Card, Seat} from '../../../server/src/go-fish/engine.mjs';

/** You are seat 0 and the computer is seat 1. */
export type State = Table & {
  phase: 'playing' | 'done'; message: string; round: number;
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

export const shuffle = (random = Math.random): Card[] => rules.shuffle(random);

export function fresh(random = Math.random, deck = shuffle(random)): State {
  const table = rules.deal(deck);
  const dealt = [0, 1].flatMap(seat => table.books[seat].map(rank => `${seat ? 'The computer was' : 'You were'} dealt a book of ${rankName(rank)}. `));
  return {...table, phase: 'playing', message: dealt.join('') + 'Ask the computer for a rank you hold.', round: 1};
}

export const ask = (s: State, rank: number): State => s.phase === 'playing' && s.turn === 0 ? request(s, rank) : s;

function request(s: State, rank: number): State {
  const asked = rules.ask(s, rank);
  if (!asked) return s;
  const {table, event: {seat, given, drew, made, refills, again}} = asked, you = seat === 0;
  const said = [`${you ? 'You' : 'The computer'} asked for ${rankName(rank)}.`];
  let added = you ? given ? rank : drew ?? undefined : undefined, next = '';
  if (given) said.push(you ? `The computer gave you ${given}.` : `You gave it ${given}.`);
  else if (drew) {
    // The computer's card stays hidden, unless it earns another ask.
    said.push(`Go fish! ${you ? 'You' : 'It'} drew ${you || again ? one(drew) : 'a card'}`);
    next = again ? `, so ${you ? 'ask again' : 'it asks again'}.` : '.';
  } else said.push(`${you ? 'The computer has' : 'You have'} none, and the stock is empty.`);
  const extra = made.map(book => `That is a book of ${rankName(book.rank)} for ${book.seat ? 'the computer' : 'you'}.`);
  for (const refill of refills) {
    if (!refill.seat) added = refill.rank;
    const pronoun = you && refill.seat ? 'It' : refill.seat ? 'The computer' : 'You';
    extra.push(`${pronoun} had no cards left, so ${refill.seat ? 'it' : 'you'} drew ${refill.seat ? 'one' : one(refill.rank)}.`);
  }
  const done = rules.finished(table), [yours, theirs] = table.books.map(books => books.length);
  const then = done ? yours > theirs ? `You win, ${yours} books to ${theirs}.` : `The computer wins, ${theirs} books to ${yours}.`
    : again ? you ? 'Ask again.' : 'It asks again.' : you ? 'The computer’s turn.' : 'Your turn.';
  // "You drew a 7, so ask again." needs no other ending, unless something happened in between.
  let message = next && again && !extra.length && !done ? said.join(' ') + next : [said.join(' ') + (next && '.'), ...extra, then].join(' ');
  // A live region stays silent when its text does not change, so a repeated ask has to read differently.
  if (message === s.message) message = message.replace(said[0], said[0].replace('.', ' again.'));
  return {...table, phase: done ? 'done' : 'playing', message, round: s.round + 1, added, again,
    earlier: s.again ? [...s.earlier ?? [], s.message] : []};
}

export function computerTurn(s: State, random = Math.random): State {
  if (s.phase !== 'playing' || s.turn !== 1) return s;
  const ranks = [...new Set(s.hands[1].map(card => card.rank))];
  return request(s, ranks[Math.floor(random() * ranks.length)]);
}
