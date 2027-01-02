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

/** How the texts name the other player: at the start of a sentence, inside one, and again after that. */
export type Rival = {The: string; the: string; It: string; it: string};
const computer: Rival = {The: 'The computer', the: 'the computer', It: 'It', it: 'it'};
export const person = (name: string): Rival => ({The: name, the: name, It: name, it: name});

/** The books that were dealt, yours first. */
export const dealt = (books: number[][], rival = computer) => books.flatMap((ranks, who) => ranks.map(rank =>
  `${who ? `${rival.The} was` : 'You were'} dealt a book of ${rankName(rank)}.`));

/** One ask, as you may know it. */
export type Told = {
  you: boolean; rank: number; given: number; drew: boolean; card?: number; again: boolean;
  made: {you: boolean; rank: number}[]; refills: {you: boolean; card?: number}[];
};
/** What an ask did. `then` is what comes next, and `more` is the same after "so", when the card drawn is the reason. */
export function happened({you, rank, given, drew, card, again, made, refills}: Told, rival: Rival, then = '', more = '', repeated = false): string {
  const text = [`${you ? 'You' : rival.The} asked for ${rankName(rank)}${repeated ? ' again' : ''}.`];
  if (given) text.push(you ? `${rival.The} gave you ${given}.` : `You gave ${rival.it} ${given}.`);
  else if (drew) {
    const fish = `Go fish! ${you ? 'You' : rival.It} drew ${card ? one(card) : 'a card'}`;
    if (again && more && !made.length && !refills.length) return [...text, `${fish}, so ${more}.`].join(' ');
    text.push(fish + '.');
  } else text.push(`${you ? `${rival.The} has` : 'You have'} none, and the stock is empty.`);
  for (const book of made) text.push(`That is a book of ${rankName(book.rank)} for ${book.you ? 'you' : rival.the}.`);
  for (const refill of refills) {
    const who = refill.you ? 'You' : you ? rival.It : rival.The;
    text.push(`${who} had no cards left, so ${refill.you ? 'you' : rival.it} drew ${refill.card ? one(refill.card) : 'one'}.`);
  }
  return [...text, then].filter(Boolean).join(' ');
}
/** The rank you just received. */
export const received = ({you, rank, given, card, refills}: Told) => refills.find(refill => refill.you)?.card ?? (you ? given ? rank : card : undefined);

export function fresh(random = Math.random, deck = shuffle(random)): State {
  const table = rules.deal(deck);
  return {...table, phase: 'playing', message: [...dealt(table.books), 'Ask the computer for a rank you hold.'].join(' '), round: 1};
}

export const ask = (s: State, rank: number): State => s.phase === 'playing' && s.turn === 0 ? request(s, rank) : s;

function request(s: State, rank: number): State {
  const asked = rules.ask(s, rank);
  if (!asked) return s;
  const {table, event} = asked, you = event.seat === 0, {again} = event;
  // The computer's card stays hidden, unless it earns another ask.
  const told: Told = {...event, you, drew: event.drew !== null, card: you || again ? event.drew ?? undefined : undefined,
    made: event.made.map(book => ({...book, you: !book.seat})), refills: event.refills.map(({seat, rank}) => seat ? {you: false} : {you: true, card: rank})};
  const done = rules.finished(table), [yours, theirs] = table.books.map(books => books.length);
  const then = done ? yours > theirs ? `You win, ${yours} books to ${theirs}.` : `The computer wins, ${theirs} books to ${yours}.`
    : again ? you ? 'Ask again.' : 'It asks again.' : you ? 'The computer’s turn.' : 'Your turn.';
  const more = done ? '' : you ? 'ask again' : 'it asks again';
  let message = happened(told, computer, then, more);
  // A live region stays silent when its text does not change, so a repeated ask has to read differently.
  if (message === s.message) message = happened(told, computer, then, more, true);
  return {...table, phase: done ? 'done' : 'playing', message, round: s.round + 1, added: received(told), again,
    earlier: s.again ? [...s.earlier ?? [], s.message] : []};
}

export function computerTurn(s: State, random = Math.random): State {
  if (s.phase !== 'playing' || s.turn !== 1) return s;
  const ranks = [...new Set(s.hands[1].map(card => card.rank))];
  return request(s, ranks[Math.floor(random() * ranks.length)]);
}
