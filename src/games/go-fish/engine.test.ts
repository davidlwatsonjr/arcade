import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {ask, computerTurn, fresh, hasRank, rankName, shuffle, type Card, type State} from './engine';

const cards = (...ranks: number[]): Card[] => ranks.map((rank, i) => ({rank, suit: ranks.slice(0, i).filter(other => other === rank).length}));
/** `deck` is drawn from its end. */
const table = (yours: number[], theirs: number[], deck: number[], more: Partial<State> = {}): State =>
  ({hands: [cards(...yours), cards(...theirs)], deck: cards(...deck), books: [[], []], turn: 0, phase: 'playing', message: '', round: 5, ...more});
const ranks = (s: State, seat: number) => s.hands[seat].map(card => card.rank);
const seeded = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
const total = (s: State) => s.hands.flat().length + s.deck.length + 4 * s.books.flat().length;

describe('Go Fish', () => {
  it('starts with seven cards each, from 52 unique cards', () => {
    expect(new Set(shuffle().map(card => card.rank + '-' + card.suit)).size).toBe(52);
    const s = fresh(seeded(3));
    expect(s.hands.map(hand => hand.length)).toEqual([7, 7]);
    expect(s.deck).toHaveLength(38);
    expect(s.message).toBe('Ask the computer for a rank you hold.');
  });
  it('lays down a book that was dealt', () => {
    // Unshuffled, except that the last seven cards of the stock hold four kings.
    const deal = shuffle(() => .999999), s = fresh(undefined, [...[13, 13, 13, 13, 1, 2, 3].map((rank, i) => ({rank, suit: i % 4})), ...deal.slice(7)]);
    expect(s.books).toEqual([[13], []]);
    expect(ranks(s, 0)).toEqual([1, 2, 3]);
    expect(s.message).toBe('You were dealt a book of kings. Ask the computer for a rank you hold.');
  });
  it('refuses a rank that you do not hold, and an ask out of turn', () => {
    const s = table([1, 7], [2, 3], [4, 5]);
    expect(ask(s, 2)).toBe(s);
    expect(hasRank(s, 2)).toBe(false);
    const waiting = {...s, turn: 1 as const};
    expect(ask(waiting, 7)).toBe(waiting);
  });
  it('hands over every copy, and you ask again', () => {
    const s = ask(table([7, 1], [7, 7, 2], [4, 5]), 7);
    expect(ranks(s, 0)).toEqual([7, 1, 7, 7]);
    expect(ranks(s, 1)).toEqual([2]);
    expect(s).toMatchObject({turn: 0, added: 7, message: 'You asked for 7s. The computer gave you 2. Ask again.'});
  });
  it('lets you ask again after drawing the rank you asked for', () => {
    const s = ask(table([7, 1], [2, 3], [4, 7]), 7);
    expect(ranks(s, 0)).toEqual([7, 1, 7]);
    expect(s).toMatchObject({turn: 0, added: 7, message: 'You asked for 7s. Go fish! You drew a 7, so ask again.'});
  });
  it('ends your turn after drawing another rank', () => {
    const s = ask(table([7, 1], [2, 3], [4, 8]), 7);
    expect(s).toMatchObject({turn: 1, added: 8, message: 'You asked for 7s. Go fish! You drew an 8. The computer’s turn.'});
  });
  it('makes a book from a transfer', () => {
    const s = ask(table([7, 7, 1], [7, 7, 2], [4, 5]), 7);
    expect(s.books).toEqual([[7], []]);
    expect(ranks(s, 0)).toEqual([1]);
    expect(s.message).toBe('You asked for 7s. The computer gave you 2. That is a book of 7s for you. Ask again.');
  });
  it('makes a book from a draw, even of another rank', () => {
    const lucky = ask(table([7, 7, 7, 1], [2, 3], [4, 7]), 7);
    expect(lucky.books[0]).toEqual([7]);
    expect(lucky).toMatchObject({turn: 0});
    const other = ask(table([7, 11, 11, 11], [2, 3], [4, 11]), 7);
    expect(other).toMatchObject({turn: 1, books: [[11], []], message: 'You asked for 7s. Go fish! You drew a jack. That is a book of jacks for you. The computer’s turn.'});
  });
  it('refills an empty hand from the stock, and says so', () => {
    const yours = ask(table([7, 7], [7, 7, 2], [4, 12]), 7);
    expect(ranks(yours, 0)).toEqual([12]);
    expect(yours).toMatchObject({turn: 0, added: 12, message: 'You asked for 7s. The computer gave you 2. That is a book of 7s for you. You had no cards left, so you drew a queen. Ask again.'});
    const theirs = ask(table([7, 1], [7, 7], [4, 12]), 7);
    expect(ranks(theirs, 1)).toEqual([12]);
    expect(theirs.message).toBe('You asked for 7s. The computer gave you 2. It had no cards left, so it drew one. Ask again.');
  });
  it('explains an empty stock', () => {
    const s = ask(table([7, 7, 1], [1, 1, 1, 2, 2], []), 7);
    expect(s).toMatchObject({turn: 1, message: 'You asked for 7s. The computer has none, and the stock is empty. The computer’s turn.'});
    expect(s.added).toBeUndefined();
  });
  it('tells you only what the computer’s turn makes public', () => {
    const gave = computerTurn(table([7, 7, 1], [7], [4, 5], {turn: 1}));
    expect(gave.message).toBe('The computer asked for 7s. You gave it 2. It asks again.');
    const drew = computerTurn(table([1], [7], [4, 12], {turn: 1}));
    expect(drew).toMatchObject({turn: 0, message: 'The computer asked for 7s. Go fish! It drew a card. Your turn.'});
    expect(drew.added).toBeUndefined();
    // A lucky draw is shown, as at a real table.
    expect(computerTurn(table([1], [7], [4, 7], {turn: 1})).message).toBe('The computer asked for 7s. Go fish! It drew a 7, so it asks again.');
  });
  it('keeps the earlier asks of the same turn', () => {
    let s = computerTurn(table([7, 1], [7], [4, 5, 9], {turn: 1}));
    expect(s.earlier).toEqual([]);
    s = computerTurn({...s, hands: [s.hands[0], cards(7)]});
    expect(s.earlier).toEqual(['The computer asked for 7s. You gave it 1. It asks again.']);
    expect(s.turn).toBe(0);
    expect(ask(s, 1).earlier).toEqual([]);
  });
  it('words a repeated lucky draw differently, so that it is announced', () => {
    const first = ask(table([7], [2], [5, 7, 7]), 7), second = ask(first, 7);
    expect(first.message).toBe('You asked for 7s. Go fish! You drew a 7, so ask again.');
    expect(second.message).toBe('You asked for 7s again. Go fish! You drew a 7, so ask again.');
    // In every game, no message is the same as the one before it.
    for (let seed = 1; seed <= 400; seed++) {
      const random = seeded(seed);
      for (let s = fresh(random), next; s.phase === 'playing'; s = next) {
        next = s.turn ? computerTurn(s, random) : ask(s, s.hands[0][Math.floor(random() * s.hands[0].length)].rank);
        expect(next.message).not.toBe(s.message);
      }
    }
  });
  it('ends with 13 books, 52 cards at every step and one winner, over 200 seeded games', () => {
    const winners = [0, 0];
    for (let seed = 1; seed <= 200; seed++) {
      const random = seeded(seed);
      let s = fresh(random), steps = 0;
      expect(total(s)).toBe(52);
      while (s.phase === 'playing') {
        if (steps++ > 1000) throw Error(`seed ${seed} does not end`);
        const held = [...new Set(ranks(s, 0))], before = s;
        s = s.turn ? computerTurn(s, random) : ask(s, held[Math.floor(random() * held.length)]);
        expect(s).not.toBe(before);
        expect(total(s)).toBe(52);
        // Nobody is asked to play without cards.
        if (s.phase === 'playing') expect(s.hands[s.turn].length).toBeGreaterThan(0);
      }
      expect([...s.books[0], ...s.books[1]].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]);
      const [yours, theirs] = s.books.map(books => books.length);
      winners[yours > theirs ? 0 : 1]++;
      expect(s.message).toContain(yours > theirs ? `You win, ${yours} books to ${theirs}.` : `The computer wins, ${theirs} books to ${yours}.`);
    }
    expect(Math.min(...winners)).toBeGreaterThan(50);
  });
  it('names ranks in words', () => {
    expect([1, 6, 8, 11, 12, 13].map(rank => rankName(rank))).toEqual(['aces', '6s', '8s', 'jacks', 'queens', 'kings']);
  });
  it('resumes a game saved by an older version', () => {
    const saved: State = JSON.parse(readFileSync('browser-tests/fixtures/go-fish-save.json', 'utf8'));
    expect(total(saved)).toBe(52);
    expect(saved.earlier).toBeUndefined();
    const s = ask(saved, saved.hands[0][0].rank);
    expect(s.round).toBe(saved.round + 1);
    expect(total(s)).toBe(52);
  });
});
