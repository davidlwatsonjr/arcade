import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
// @ts-expect-error The declaration covers only what the client uses.
import {ginRummy} from '../../../server/src/gin-rummy/match.mjs';
import {arrange, computer, deadwood, deck, discardCard, draw, gameWinner, meld, nextRound, settle, start, statusText, winningScore, type Card, type State, type Suit} from './engine';

const suits: Record<string, Suit> = {s: '♠', h: '♥', d: '♦', c: '♣'};
/** '4s 10h' is the 4 of spades and the 10 of hearts. */
const cards = (text: string): Card[] => text.split(' ').filter(Boolean).map(item => {
  const suit = suits[item.at(-1)!], rank = Number(item.slice(0, -1));
  return {id: suit + rank, rank, suit};
});
const names = (hand: Card[]) => hand.map(card => card.rank + Object.keys(suits).find(key => suits[key] === card.suit)!).join(' ');

/** A round where you hold 11 cards and must discard. */
const holding = (yours: string, theirs: string, more: Partial<State> = {}): State =>
  ({...start(), hands: [cards(yours), cards(theirs)], phase: 'discard', turn: 0, ...more});
const knock = (yours: string, theirs: string, discard: string, more?: Partial<State>) =>
  discardCard(holding(`${yours} ${discard}`, theirs, more), cards(discard)[0].id, true);

/** Three melds and a lone 4: knocks with 4. */
const four = '5s 6s 7s 9h 9d 9c 1h 2h 3h 4d';
/** Nothing matches, and nothing extends `four`. */
const loose = '13s 12h 11d 13c 10s 6d 6c 2c 2d 11h';

describe('Gin Rummy melds', () => {
  it('uses a unique 52-card deck and deals 10 each', () => {
    expect(new Set(deck().map(card => card.id)).size).toBe(52);
    expect(start().hands.map(hand => hand.length)).toEqual([10, 10]);
  });
  it('recognizes sets and runs, with ace low only', () => {
    expect(meld(cards('7s 7h 7d'))).toBe(true);
    expect(meld(cards('1s 2s 3s'))).toBe(true);
    expect(meld(cards('12s 13s 1s'))).toBe(false);
    expect(meld(cards('4s 5s 6h'))).toBe(false);
    expect(meld(cards('7s 7h'))).toBe(false);
    expect(deadwood(cards('12s 13s 1s'))).toBe(21);
  });
  it('chooses the best of overlapping melds', () => {
    // The 7 of spades fits the set and the run. Keeping the set leaves 5 + 6; keeping the run leaves 7 + 7.
    const best = arrange(cards('5s 6s 7s 7h 7d'));
    expect(best.points).toBe(11);
    expect(names(best.deadwood)).toBe('5s 6s');
    // A fourth 7 frees the 7 of spades for the run.
    expect(arrange(cards('5s 6s 7s 7h 7d 7c')).points).toBe(0);
    expect(arrange(cards('1s 2s 3s 4s 5s 6s 4h 4d')).points).toBe(8);
  });
});

describe('Gin Rummy layoffs', () => {
  const against = (knocker: string, defender: string) => settle(cards(knocker), cards(defender)).defender;
  it('extends a set', () => {
    const {layoffs, points} = against('8s 8h 8d 2c', '8c 13s 12h');
    expect(names(layoffs)).toBe('8c');
    expect(points).toBe(20);
  });
  it('extends both ends of a run, and by two cards in sequence', () => {
    expect(names(against('5s 6s 7s 2c', '4s 8s 13h').layoffs).split(' ').sort()).toEqual(['4s', '8s']);
    const two = against('5s 6s 7s 2c', '9s 8s 13h');
    expect(names(two.layoffs).split(' ').sort()).toEqual(['8s', '9s']);
    expect(two.points).toBe(10);
    // Without the 8, the 9 does not reach.
    expect(against('5s 6s 7s 2c', '9s 13h')).toMatchObject({layoffs: [], points: 19});
    // Nothing goes below the ace or above the king.
    expect(against('1s 2s 3s 2c', '13s')).toMatchObject({layoffs: [], points: 10});
  });
  it('breaks a meld when that leaves less deadwood', () => {
    // Keeping 4-5-6 of hearts leaves 4 + 4. Laying off the 6 frees the 4 for a set and leaves only the 5.
    const defender = '4h 5h 6h 4d 4c';
    expect(arrange(cards(defender)).points).toBe(8);
    const {melds, layoffs, points} = against('6s 6d 6c 2c', defender);
    expect(melds.map(names)).toEqual([expect.stringMatching(/^4. 4. 4.$/)]);
    expect(names(layoffs)).toBe('6h');
    expect(points).toBe(5);
  });
  it('puts a card on the run when that lets another follow', () => {
    // The 4 of spades fits the 4s and the run. Only on the run can the 3 follow.
    expect(against('4h 4d 4c 5s 6s 7s 2c', '4s 3s').points).toBe(0);
  });
  it('are not allowed against gin', () => {
    expect(settle(cards('5s 6s 7s 9h 9d 9c 9s'), cards('8s 13h'))).toMatchObject({gin: true, defender: {layoffs: [], points: 18}, points: 43});
  });
});

describe('Gin Rummy rounds', () => {
  it('scores a knock', () => {
    const s = knock(four, loose, '12c');
    // 10+10+10+10+10+6+6+2+2+10 = 76, less 4.
    expect(s).toMatchObject({phase: 'round-end', winner: 0, scores: [72, 0]});
    expect(statusText(s)).toBe('You knocked with 4. The computer has 76. 76 − 4 = 72 points for you.');
  });
  it('allows a knock at 10 and refuses one at 11', () => {
    const ten = '5s 6s 7s 9h 9d 9c 1h 2h 3h 10d';
    expect(knock(ten, loose, '12c')).toMatchObject({phase: 'round-end', winner: 0});
    const eleven = holding('5s 6s 7s 9h 9d 9c 1h 1d 3h 6d 12c', loose);
    expect(deadwood(eleven.hands[0].slice(0, 10))).toBe(11);
    expect(discardCard(eleven, '♣12', true)).toBe(eleven);
  });
  it('scores gin', () => {
    const s = knock('5s 6s 7s 9h 9d 9c 1h 2h 3h 4h', loose, '12c');
    expect(s).toMatchObject({winner: 0, scores: [101, 0]});
    expect(statusText(s)).toBe('You went gin. The computer has 76. 25 + 76 = 101 points for you.');
  });
  it('scores an undercut, also on equal deadwood', () => {
    const equal = knock(four, '10s 11s 12s 13s 6d 6h 6c 1s 1d 2c', '12c');
    expect(equal).toMatchObject({winner: 1, scores: [0, 25]});
    expect(statusText(equal)).toBe('Undercut! You knocked with 4. The computer has 4. 25 + 0 = 25 points for the computer.');
    expect(knock(four, '10s 11s 12s 13s 6d 6h 6c 1s 1d 1c', '12c')).toMatchObject({winner: 1, scores: [0, 29]});
  });
  it('lets a layoff cause an undercut', () => {
    // 8 of spades extends 5-6-7, leaving 2.
    const s = knock(four, '10h 11h 12h 13h 6d 6h 6c 1s 1d 8s', '12c');
    expect(s).toMatchObject({winner: 1, scores: [0, 27]});
    expect(statusText(s)).toBe('Undercut! You knocked with 4. The computer laid off the 8 of spades and has 2. 25 + 2 = 27 points for the computer.');
  });
  it('is void when two stock cards are left', () => {
    const s = discardCard(holding(`${four} 12c`, loose, {stock: cards('3c 5c'), scores: [30, 12]}), '♣12');
    expect(s).toMatchObject({phase: 'round-end', winner: null, scores: [30, 12]});
    expect(statusText(s)).toBe('Only two cards are left in the stock, so the round is void. No points.');
    expect(discardCard(holding(`${four} 12c`, loose, {stock: cards('3c 5c 5d')}), '♣12').phase).toBe('draw');
  });
  it('refuses to discard before drawing, or the card just taken', () => {
    const s = start();
    expect(discardCard(s, s.hands[0][0].id)).toBe(s);
    const took = draw({...s, hands: [cards(four), cards(loose)], discard: cards('7h')}, 'discard');
    expect(statusText(took)).toBe('You took the 7 of hearts. Choose another card to discard.');
    expect(discardCard(took, '♥7')).toBe(took);
    expect(statusText(took, '♥7')).toBe('You just took the 7 of hearts, so you cannot discard it this turn.');
    expect(draw(took, 'stock')).toBe(took);
  });
  it('says what a discard leaves before you confirm it', () => {
    const s = holding(`${four} 12c`, loose);
    expect(statusText(s, '♣12')).toBe('Discarding the Queen of clubs leaves 4 deadwood. You can knock.');
    expect(statusText(s, '♦4')).toBe('Discarding the 4 of diamonds leaves 10 deadwood. You can knock.');
    expect(statusText(s, '♠6')).toBe('Discarding the 6 of spades leaves 26 deadwood. You need 10 or fewer to knock.');
    expect(statusText(holding('5s 6s 7s 9h 9d 9c 1h 2h 3h 4h 12c', loose), '♣12')).toBe('Discarding the Queen of clubs leaves no deadwood. Knock to go gin.');
  });
  it('describes the computer’s turn', () => {
    const theirs = '5s 6s 7s 9h 9d 13c 12h 11d 2c 3d';
    let s: State = {...start(), hands: [cards(loose), cards(theirs)], turn: 1, stock: cards('1c 1d 1s 4c 4h'), discard: cards('9c')};
    expect(statusText(s)).toBe('The computer is thinking.');
    s = computer(computer(s));
    expect(statusText(s)).toBe('The computer took the 9 of clubs and discarded the King of clubs. Draw from the stock or take the discard.');
    s = computer(computer({...s, turn: 1, discard: cards('1h')}));
    expect(statusText(s)).toMatch(/^The computer drew from the stock and discarded the /);
  });
  it('states a calculation equal to the score change in 200 seeded games', () => {
    let seed = 148;
    const random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    const seen = new Set<string>();
    let scores: [number, number] = [0, 0];
    for (let game = 0; game < 200; game++) {
      // Both seats play the computer's way.
      let s = start(scores, game + 1, random);
      if (game % 2) s = {...s, turn: 1};
      while (s.phase !== 'round-end') {
        const seat = s.turn, view: State = seat ? s : {...s, turn: 1, hands: [s.hands[1], s.hands[0]], scores: [s.scores[1], s.scores[0]]};
        const next = computer(view);
        if (seat) {s = next; continue;}
        if (next.phase === 'discard') {s = draw(s, next.takenId ? 'discard' : 'stock'); continue;}
        const gave = next.discard.at(-1)!;
        s = discardCard(s, gave.id, next.phase === 'round-end' && next.winner !== null);
      }
      const change = [s.scores[0] - scores[0], s.scores[1] - scores[1]], text = statusText(s);
      const sum = /(\d+) ([−+]) (\d+) = (\d+) points for (you|the computer)\.$/.exec(text);
      if (!sum) expect([text, change]).toEqual(['Only two cards are left in the stock, so the round is void. No points.', [0, 0]]);
      else {
        const [, a, sign, b, total, who] = sum;
        expect(sign === '+' ? +a + +b : +a - +b).toBe(+total);
        expect(change).toEqual(who === 'you' ? [+total, 0] : [0, +total]);
      }
      seen.add(text.replace(/[.!].*/, '').replace(/\d+/, 'n'));
      scores = s.scores;
    }
    expect(seen.size).toBeGreaterThanOrEqual(4);
  }, 20_000);
});

describe('a Gin Rummy game to 100 points', () => {
  /** Seat 0 knocks with 4 against 10, for 6 points. */
  const knockFrom = (scores: [number, number]) => discardCard({...start(scores, 5), phase: 'discard', drawnId: '♣13',
    hands: [cards('5s 6s 7s 9h 9d 9c 1h 2h 3h 4d 13c'), cards('10s 11s 12s 6d 6h 6c 1c 2c 3c 12d')]}, '♣13', true);
  it.each([[93, 99, null], [94, 100, 0], [99, 105, 0]])('from %i points, a knock makes %i', (before, after, winner) => {
    for (const other of [0, 99]) {
      const s = knockFrom([before, other]);
      expect(s).toMatchObject({phase: 'round-end', scores: [after, other]});
      expect(gameWinner(s)).toBe(winner);
    }
  });
  it('is won by either side, only once the round is over', () => {
    const done = {phase: 'round-end' as const};
    expect(gameWinner({...done, scores: [40, 100]})).toBe(1);
    expect(gameWinner({...done, scores: [140, 100]})).toBe(0);
    for (const phase of ['draw', 'discard'] as const) expect(gameWinner({phase, scores: [40, 130]})).toBeNull();
    // Only an older save can hold a tie.
    expect(gameWinner({...done, scores: [120, 120]})).toBeNull();
  });
  it('plays on after a void round', () => {
    const s = discardCard({...start([99, 98], 4), phase: 'discard', stock: cards('1c 1d'), hands: [cards('5s 13c'), cards('2s')]}, '♣13');
    expect(s).toMatchObject({phase: 'round-end', winner: null, scores: [99, 98]});
    expect(gameWinner(s)).toBeNull();
    expect(nextRound(s)).toMatchObject({phase: 'draw', round: 5, scores: [99, 98]});
  });
  it('accepts no further play once it is won', () => {
    const s = knockFrom([94, 30]);
    for (const next of [nextRound(s), draw(s, 'stock'), discardCard(s, '♠5'), computer({...s, turn: 1})]) expect(next.scores).toEqual(s.scores);
    expect(nextRound(s)).toBe(s);
    expect(draw(s, 'stock')).toBe(s);
    expect(discardCard(s, '♠5', true)).toBe(s);
  });
  it('has the same winning score as a match', () => {
    const match = ginRummy.create(Math.random);
    for (const [points, winner] of [[winningScore - 1, null], [winningScore, 1]] as const)
      expect(ginRummy.outcome({...match, phase: 'round-end', winner: 0, scores: [points, 0]})).toBe(winner);
  });
});

describe('Gin Rummy saves', () => {
  const old: Record<'below' | 'playing' | 'between', State> = JSON.parse(readFileSync('browser-tests/fixtures/gin-rummy-target-saves.json', 'utf8'));
  it('finds the winner of saves from before the winning score', () => {
    expect([old.below, old.playing, old.between].map(gameWinner)).toEqual([null, null, 1]);
    expect(nextRound({...old.between, scores: [119, 119]})).toMatchObject({phase: 'draw', round: old.between.round + 1, scores: [119, 119]});
  });
  const saved: State = JSON.parse(readFileSync('browser-tests/fixtures/gin-rummy-save.json', 'utf8'));
  it('plays on from a round saved by an older version, with the same scores', () => {
    expect(saved).toMatchObject({phase: 'discard', turn: 0});
    expect(saved.scores[0] + saved.scores[1]).toBeGreaterThan(0);
    expect(statusText(saved)).toBe('Choose a card to discard.');
    const next = discardCard(saved, saved.hands[0].find(card => card.id !== saved.takenId)!.id);
    expect(next).toMatchObject({turn: 1, phase: 'draw', scores: saved.scores, round: saved.round});
  });
  it('keeps the words of a round that an older version finished', () => {
    expect(statusText({...saved, phase: 'round-end', winner: 0, message: 'Knock! 12 points.'})).toBe('Knock! 12 points.');
  });
});
