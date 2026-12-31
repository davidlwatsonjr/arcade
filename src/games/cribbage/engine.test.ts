import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {allowed, computer, deck, discard, go, handItems, itemText, peg, settle, scoreHand, start, statusText, type Card, type Side, type State} from './engine';

/** '5H 11C' is the 5 of hearts and the Jack of clubs. */
const cards = (text: string): Card[] => text.split(' ').filter(Boolean).map(item => {
  const suit = item.at(-1) as Card['suit'], rank = Number(item.slice(0, -1));
  return {id: suit + rank, rank, suit};
});
const id = (text: string) => cards(text)[0].id;
/** Pegging, with cards already on the table. The starter and both hands score nothing unless given. */
const pegging = (yours: string, theirs: string, table = '', more: Partial<State> = {}): State => {
  const sequence = cards(table);
  return {...start([50, 40], 1, 4), phase: 'peg', turn: 0, hands: [cards(yours), cards(theirs)], original: [cards('2S 4H 6D 8C'), cards('2S 4H 6D 8C')], crib: cards('2S 4H 6D 8C'),
    starter: cards('13H')[0], sequence, count: sequence.reduce((sum, card) => sum + Math.min(card.rank, 10), 0), last: sequence.length ? 1 : null, played: sequence, ...more};
};
const items = (hand: string, starter: string, crib = false) => handItems(cards(hand), cards(starter)[0], crib).map(itemText);
const plays = (s: State, ...moves: string[]) => moves.reduce((s, move) => move === 'Go' ? go(s) : peg(s, id(move)), s);

describe('Cribbage deal', () => {
  it('has 52 unique cards and deals six each', () => {
    expect(new Set(deck().map(card => card.id)).size).toBe(52);
    expect(start().hands.map(hand => hand.length)).toEqual([6, 6]);
  });
  it('sends two cards each to the crib and turns the starter', () => {
    const s = {...start([0, 0], 1), deck: cards('9D 5C')};
    const [a, b] = s.hands[0], next = discard(s, [a.id, b.id]);
    expect(next.hands.map(hand => hand.length)).toEqual([4, 4]);
    expect(next.crib).toHaveLength(4);
    expect(next.crib.slice(0, 2)).toEqual([a, b]);
    expect(next).toMatchObject({phase: 'peg', turn: 0, scores: [0, 0], starter: {id: 'C5'}});
    expect(statusText(s)).toBe('Choose two cards for the computer’s crib.');
    expect(statusText(next)).toBe('The starter is the 5 of clubs. Your turn.');
    expect(statusText(s, s.hands[0][2].id)).toBe('You already chose two cards. Unselect one first.');
    expect(discard(s, [a.id])).toBe(s);
    expect(discard(s, [a.id, a.id])).toBe(s);
  });
  it('gives the dealer two for his heels', () => {
    const s = {...start([10, 10], 0), deck: cards('11D')};
    const next = discard(s, s.hands[0].slice(0, 2).map(card => card.id));
    expect(next.scores).toEqual([12, 10]);
    expect(statusText(next)).toBe('The starter is the Jack of diamonds. His heels for 2: you deal. The computer’s turn.');
  });
});

describe('Cribbage pegging', () => {
  const scored = (s: State) => s.events?.map(event => `${event.side} ${itemText(event)}`);
  it.each([
    ['fifteen', '8C', '7H', ['0 Fifteen for 2'], 'You played the 7 of hearts. Count 15. Fifteen for 2. The computer’s turn.'],
    ['a pair', '7C', '7H', ['0 Pair for 2'], 'You played the 7 of hearts. Count 14. Pair for 2. The computer’s turn.'],
    ['three of a kind', '2C 2D', '2H', ['0 Three of a kind for 6'], 'You played the 2 of hearts. Count 6. Three of a kind for 6. The computer’s turn.'],
    ['four of a kind', '2C 2D 2S', '2H', ['0 Four of a kind for 12'], 'You played the 2 of hearts. Count 8. Four of a kind for 12. The computer’s turn.'],
    ['a run in any order', '4C 6D 3S', '5H', ['0 Run of 4 for 4'], 'You played the 5 of hearts. Count 18. Run of 4 for 4. The computer’s turn.'],
    ['fifteen and a run', '4C 6D', '5H', ['0 Fifteen for 2', '0 Run of 3 for 3'], 'You played the 5 of hearts. Count 15. Fifteen for 2. Run of 3 for 3. The computer’s turn.'],
    ['nothing', '4C 6D 4S', '9H', undefined, 'You played the 9 of hearts. Count 23. The computer’s turn.'],
  ])('scores %s', (_, table, card, expected, text) => {
    const s = peg(pegging(`${card} 1S`, '1C 1D', table), id(card));
    expect(scored(s)).toEqual(expected);
    expect(s.scores[0]).toBe(50 + (s.events ?? []).reduce((sum, event) => sum + event.points, 0));
    expect(statusText(s)).toBe(text);
  });
  it('scores 31 for two, without a point for Go, and the other player leads', () => {
    const s = peg(pegging('9H 9S', '1C 1D', '10C 2D 10S'), id('9H'));
    expect(s).toMatchObject({count: 0, sequence: [], turn: 1, scores: [52, 40]});
    expect(statusText(s)).toBe('You played the 9 of hearts. Count 31. Thirty-one for 2. A new count starts. The computer’s turn.');
    // The finished cards stay in view until the next one is played.
    expect(s.shown).toHaveLength(4);
    expect(peg(s, id('1C')).shown).toBeUndefined();
  });
  it('after a Go with both players stuck, the player who did not play the last card leads', () => {
    // The computer played last. Neither can play at 30.
    const s = go(pegging('9H 8S', '10H 7D', '10C 10D 10S'));
    expect(s).toMatchObject({turn: 0, count: 0, scores: [50, 41]});
    expect(statusText(s)).toBe('You said Go. The computer gets Go for 1. A new count starts. Your turn.');
    const mirrored = go(pegging('10H 7D', '9H 8S', '10C 10D 10S', {turn: 1, last: 0}));
    expect(mirrored).toMatchObject({turn: 1, count: 0, scores: [51, 40]});
    expect(statusText(mirrored)).toBe('The computer said Go. You get Go for 1. A new count starts. The computer’s turn.');
  });
  it('lets a player go on alone after a Go, then gives the point', () => {
    let s = go(pegging('10H 9S', '1C 2D 10S', '9C 8D 10D'));
    expect(s).toMatchObject({turn: 1, count: 27, scores: [50, 40]});
    expect(statusText(s)).toBe('You said Go. The computer’s turn.');
    s = peg(s, id('1C'));
    expect(s).toMatchObject({turn: 1, count: 28});
    s = peg(s, id('2D'));
    expect(s).toMatchObject({turn: 0, count: 0, scores: [50, 41]});
    expect(statusText(s)).toBe('The computer played the 2 of diamonds. Count 30. Go for 1. A new count starts. Your turn.');
  });
  it('refuses Go while a card fits, and a card over 31 with a reason', () => {
    const s = pegging('10H 4S', '1C', '10C 10D 5S');
    expect(go(s)).toBe(s);
    expect(peg(s, id('10H'))).toBe(s);
    expect(allowed(s, 0)).toEqual(cards('4S'));
    expect(statusText(s, id('10H'))).toBe('The 10 of hearts would make 35, over 31.');
    expect(statusText(pegging('10H 9S', '1C', '10C 10D 5S', {message: 'Count 25.'}))).toBe('Count 25. None of your cards fit under 31. Say Go.');
  });
  it('passes over a player with no cards, who never has to say Go', () => {
    // You play your last card, then the computer plays on alone.
    let s = peg(pegging('9H', '1C 2D 10S', '10C'), id('9H'));
    expect(s).toMatchObject({turn: 1, count: 19});
    s = plays(s, '10S');
    expect(s).toMatchObject({turn: 1, count: 29});
    s = plays(s, '2D');
    expect(s).toMatchObject({turn: 1, count: 0, scores: [50, 42]});
    expect(plays(s, '1C').phase).toBe('round-end');
  });
  it('scores the last card', () => {
    const s = peg(pegging('4H', '', '10C'), id('4H'));
    expect(s.phase).toBe('round-end');
    expect(scored(s)).toEqual(['0 Last card for 1']);
    // The last card makes 31: two points, not three.
    expect(scored(peg(pegging('1H', '', '10C 10D 10S'), id('1H')))).toEqual(['0 Thirty-one for 2']);
  });
});

describe('Cribbage hands', () => {
  it('lists every item of a 29 hand', () => {
    expect(scoreHand(cards('5S 5H 5D 11C'), cards('5C')[0])).toBe(29);
    expect(items('5S 5H 5D 11C', '5C')).toEqual([...Array(8).fill('Fifteen for 2'), 'Four of a kind for 12', 'His nobs for 1']);
  });
  it('lists pairs and double runs', () => {
    // 6-7-7-8 and an Ace: 7+8 twice, 6+8+1, 7+7+1, two runs of three, one pair.
    expect(items('6S 7H 7D 8C', '1C')).toEqual(['Fifteen for 2', 'Fifteen for 2', 'Fifteen for 2', 'Fifteen for 2', 'Pair for 2', 'Run of 3 for 3', 'Run of 3 for 3']);
    expect(items('9S 9H 9D 2C', '4C')).toEqual(['Fifteen for 2', 'Fifteen for 2', 'Fifteen for 2', 'Three of a kind for 6']);
  });
  it('counts a four-card flush in a hand only, and a five-card flush in both', () => {
    expect(items('2S 4S 6S 12S', '8H')).toEqual(['Flush of 4 for 4']);
    expect(items('2S 4S 6S 12S', '8H', true)).toEqual([]);
    expect(items('2S 4S 6S 12S', '8S')).toEqual(['Flush of 5 for 5']);
    expect(items('2S 4S 6S 12S', '8S', true)).toEqual(['Flush of 5 for 5']);
  });
  it('does not run around the king', () => {
    expect(items('12S 13H 1D 2C', '9H')).toEqual([]);
  });
  it('counts the non-dealer hand, the dealer hand, then the crib', () => {
    const s = peg(pegging('4H', '', '10C', {original: [cards('5S 5H 2D 1C'), cards('9S 9H 2D 13C')], crib: cards('7S 7H 3D 12C'), starter: cards('12D')[0]}), id('4H'));
    // Yours: two fifteens and a pair. The computer's: a pair. Its crib: two pairs.
    expect(s.scores).toEqual([57, 46]);
    expect(statusText(s)).toBe('You played the 4 of hearts. Count 14. Last card for 1. Your hand scores 6, the computer’s hand 2 and its crib 4.');
  });
});

describe('Cribbage reaches 121', () => {
  const won = (s: State, winner: Side, scores: [number, number]) => {
    expect(s).toMatchObject({phase: 'match-end', winner, scores, wins: winner ? [0, 1] : [1, 0]});
    expect(statusText(s)).toMatch(new RegExp(winner ? `The computer wins, ${scores[1]} to ${scores[0]}\\.$` : `You win, ${scores[0]} to ${scores[1]}\\.$`));
  };
  const scoring = {original: [cards('5S 5H 2D 1C'), cards('9S 9H 2D 13C')] as State['original'], crib: cards('7S 7H 3D 12C'), starter: cards('12D')[0]};
  it('at once on his heels', () => {
    const s = {...start([119, 120], 0), deck: cards('11D')};
    won(discard(s, s.hands[0].slice(0, 2).map(card => card.id)), 0, [121, 120]);
  });
  it('at once while pegging', () => won(peg(pegging('7H 1S', '1C', '8C', {scores: [119, 120]}), id('7H')), 0, [121, 120]));
  it('at once on a Go', () => won(go(pegging('9H 8S', '10H 7D', '10C 10D 10S', {scores: [120, 120]})), 1, [120, 121]));
  it('at once on the last card', () => won(peg(pegging('4H', '', '10C', {...scoring, scores: [120, 120]}), id('4H')), 0, [121, 120]));
  it('with the non-dealer hand before the dealer hand', () => won(peg(pegging('4H', '', '10C', {...scoring, scores: [114, 120]}), id('4H')), 0, [121, 120]));
  it('with the dealer hand before the crib', () => won(peg(pegging('4H', '', '10C', {...scoring, scores: [100, 119]}), id('4H')), 1, [107, 121]));
  it('with the crib', () => won(peg(pegging('4H', '', '10C', {...scoring, scores: [100, 115]}), id('4H')), 1, [107, 121]));
});

describe('Cribbage games', () => {
  it('scores exactly what it lists in 200 seeded hands', () => {
    let seed = 150;
    const random = Math.random;
    Math.random = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
    try {
      let s = start();
      for (let hand = 0; hand < 200; hand++) {
        const before = [...s.scores];
        s = discard(s, s.hands[0].slice(0, 2).map(card => card.id));
        for (let steps = 0; s.phase === 'peg'; steps++) {
          expect(steps).toBeLessThan(30);
          const [card] = allowed(s, 0);
          s = s.turn ? computer(s) : card ? peg(s, card.id) : go(s);
        }
        const listed = [0, 0];
        for (const {side, points} of s.events ?? []) listed[side] += points;
        const {starter, dealer} = s, order = [[1 - dealer, s.original[1 - dealer]], [dealer, s.original[dealer]], [dealer, s.crib]] as [Side, Card[]][];
        order.slice(0, s.counted).forEach(([side, cards], i) => {for (const {points} of handItems(cards, starter!, i === 2)) listed[side] += points;});
        expect([before[0] + listed[0], before[1] + listed[1]]).toEqual(s.scores);
        s = start(s.phase === 'match-end' ? [0, 0] : s.scores, (1 - s.dealer) as Side, s.round + 1, s.wins);
      }
      expect(s.wins[0] + s.wins[1]).toBeGreaterThan(5);
    } finally {Math.random = random;}
  });
  it('ends an older save that passed 121 on a Go and played on', () => {
    // The older version gave the point without ending the match.
    const saved = pegging('7D 2C', '8S', '', {scores: [121, 119], message: 'New count — peg again.'}), ended = settle(saved);
    expect(ended).toMatchObject({phase: 'match-end', winner: 0, wins: [1, 0], scores: [121, 119], counted: 0});
    expect(statusText(ended)).toBe('You win, 121 to 119.');
    const going = pegging('7D', '8S', '', {scores: [120, 119]});
    expect(settle(going)).toBe(going);
    expect(settle(ended)).toBe(ended);
  });
  it('does not say that hands were counted when an older save ends while pegging', () => {
    expect(peg(pegging('4H', '', '10C', {scores: [120, 119], counted: undefined}), id('4H'))).toMatchObject({phase: 'match-end', counted: 0});
  });
  it('resumes a hand saved by an older version during pegging', () => {
    const saved: State = JSON.parse(readFileSync('browser-tests/fixtures/cribbage-save.json', 'utf8'));
    expect(saved).toMatchObject({phase: 'peg', turn: 0});
    const [card] = allowed(saved, 0), next = peg(saved, card.id);
    expect(next.played).toEqual([...saved.played, card]);
    expect(card.id).toBe('C13');
    expect(next.count).toBe(27);
    expect(statusText(saved)).toBe(`${saved.message.trim()} Your turn.`);
  });
});
