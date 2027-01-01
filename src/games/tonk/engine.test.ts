import {readFileSync} from 'node:fs';
import {afterEach, describe, expect, it, vi} from 'vitest';
import {autoStep, computerStep, discardCard, draw, fits, fresh, gameWinner, knock, knockOdds, layoff, meld, meldValid, newGame, newRound, pip, shuffle, targetOf, targets, total, type Card, type State, type Suit} from './engine';

/** '10♥ 1♠' as cards. */
const cards = (text: string): Card[] => text.split(' ').filter(Boolean).map(id => ({id: id.slice(-1) + id.slice(0, -1), rank: Number(id.slice(0, -1)), suit: id.slice(-1) as Suit}));
const ids = (text: string) => cards(text).map(card => card.id);
const seeded = (seed: number) => () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32;
/** A legal table: the rest of the pack is the stock, drawn from its end. */
function table(yours: string, theirs: string, more: Partial<State> = {}, next = ''): State {
  const hands: State['hands'] = [cards(yours), cards(theirs)], discard = more.discard ?? cards('9♣');
  const used = new Set([...hands.flat(), ...discard, ...(more.melds ?? []).flat(2), ...cards(next)].map(card => card.id));
  return {...fresh(() => .5), hands, discard, deck: [...shuffle(() => .999999).filter(card => !used.has(card.id)), ...cards(next)], phase: 'action', turn: 0, started: true, message: '', ...more};
}
const pack = (s: State) => [...s.hands.flat(), ...s.deck, ...s.discard, ...s.melds.flat(2)].map(card => card.id);
afterEach(() => {vi.restoreAllMocks();});

describe('Tonk cards', () => {
  it('has a 52-card pack and deals five each', () => {
    const s = fresh(() => .5);
    expect(new Set(pack(s)).size).toBe(52);
    expect(s.hands.map(hand => hand.length)).toEqual([5, 5]);
    expect(pip(cards('1♠')[0]) + pip(cards('12♠')[0])).toBe(11);
  });
  it.each(['7♠ 7♥ 7♦', '7♠ 7♥ 7♦ 7♣', '2♠ 3♠ 4♠', '4♠ 2♠ 3♠ 5♠ 6♠', '1♦ 2♦ 3♦', '11♦ 12♦ 13♦'])('accepts %s', text => expect(meldValid(cards(text))).toBe(true));
  it.each(['7♠ 7♥', '2♠ 4♠ 5♠', '2♠ 3♥ 4♠', '12♦ 13♦ 1♦', '7♠ 7♥ 8♠', '7♠ 7♠ 7♥'])('rejects %s', text => expect(meldValid(cards(text))).toBe(false));
});

describe('Tonk turns', () => {
  it('draws first, and tells you the card', () => {
    const s = table('2♠ 9♦', '8♥', {phase: 'draw'}, '4♥');
    expect(discardCard(s, ids('2♠')[0])).toBe(s);
    expect(meld(s, ids('2♠ 9♦'))).toBe(s);
    expect(draw(s, 'stock')).toMatchObject({phase: 'action', drawnId: '♥4', drawnDiscardId: null, message: 'You drew the 4 of hearts.'});
    const took = draw(s, 'discard');
    expect(took).toMatchObject({phase: 'action', drawnDiscardId: '♣9', discard: [], message: 'You took the 9 of clubs.'});
    // The card you just took cannot go back at once.
    expect(discardCard(took, '♣9')).toBe(took);
    expect(draw(took, 'stock')).toBe(took);
  });
  it('discards to end the turn', () => {
    const s = discardCard(table('2♠ 9♦', '8♥'), '♦9');
    expect(s).toMatchObject({phase: 'draw', turn: 1, message: 'You discarded the 9 of diamonds. The computer’s turn.'});
    expect(s.discard.at(-1)!.id).toBe('♦9');
  });
  it('lays down a meld, and refuses an invalid one', () => {
    const s = table('4♠ 2♠ 3♠ 9♦', '8♥');
    expect(meld(s, ids('2♠ 3♠ 9♦'))).toBe(s);
    const next = meld(s, ids('4♠ 2♠ 3♠'));
    expect(next.melds[0]).toEqual([cards('2♠ 3♠ 4♠')]);
    expect(next.hands[0]).toEqual(cards('9♦'));
    expect(next.message).toBe('You laid down 2 to 4 of spades.');
  });
  it('adds a card to a meld on either side, and only where it fits', () => {
    const s = table('5♠ 6♦ 1♣', '8♥', {melds: [[cards('2♠ 3♠ 4♠')], [cards('6♠ 6♥ 6♣')]]});
    expect(fits(s, cards('5♠')[0])).toEqual([{side: 0, index: 0}]);
    expect(fits(s, cards('6♦')[0])).toEqual([{side: 1, index: 0}]);
    expect(fits(s, cards('1♣')[0])).toEqual([]);
    expect(layoff(s, '♠5', 1, 0)).toBe(s);
    const mine = layoff(s, '♠5', 0, 0);
    expect(mine.melds[0][0]).toEqual(cards('2♠ 3♠ 4♠ 5♠'));
    expect(mine.message).toBe('You added the 5 of spades to your meld.');
    const theirs = layoff(mine, '♦6', 1, 0);
    expect(theirs.melds[1][0]).toHaveLength(4);
    expect(theirs.message).toBe('You added the 6 of diamonds to the computer’s meld.');
  });
});

describe('Tonk round ends', () => {
  it.each(['draw', 'action'] as const)('a lower knock wins 1 point (%s)', phase => {
    const s = knock(table('7♠ 3♠', '9♥ 8♦', {phase}));
    expect(s).toMatchObject({phase: 'round-end', winner: 0, scores: [1, 0], message: 'You knocked with 10. The computer has 17. You win 1 point.'});
    expect(knock(s)).toBe(s);
  });
  it('a higher or tied knock gives the opponent 2 points', () => {
    expect(knock(table('10♠', '8♥'))).toMatchObject({winner: 1, scores: [0, 2], message: 'You knocked with 10. The computer has 8, which is lower: undercut! The computer wins 2 points.'});
    expect(knock(table('10♠', '13♥'))).toMatchObject({winner: 1, scores: [0, 2], message: 'You knocked with 10. The computer has 10, and a tie goes against the player who knocked. The computer wins 2 points.'});
    expect(knock(table('3♠', '2♥', {turn: 1}))).toMatchObject({winner: 1, message: 'The computer knocked with 2. You have 3. The computer wins 1 point.'});
  });
  it('an empty hand wins 2 points, by meld, layoff or discard', () => {
    const won = {phase: 'round-end', winner: 0, scores: [2, 0], message: 'You went out with no cards left! You win 2 points.'};
    expect(meld(table('2♠ 3♠ 4♠', '8♥'), ids('2♠ 3♠ 4♠'))).toMatchObject(won);
    expect(layoff(table('5♠', '8♥', {melds: [[cards('2♠ 3♠ 4♠')], []]}), '♠5', 0, 0)).toMatchObject(won);
    expect(discardCard(table('5♠', '8♥'), '♠5')).toMatchObject(won);
  });
  it('natural 50s win 2 points, and yours wins a tie', () => {
    /** Your five cards leave the end of the pack first, then the computer's. */
    const deal = (yours: string, theirs: string) => {
      const top = [...cards('5♠'), ...cards(theirs), ...cards(yours)], used = new Set(top.map(card => card.id));
      const order = [...shuffle(() => .999999).filter(card => !used.has(card.id)), ...top];
      // Undo the shuffle: choose, for each place from the end, the card that must land there.
      const pool = shuffle(() => .999999), picks: number[] = [];
      for (let i = 51; i > 0; i--) {const j = pool.findIndex(card => card.id === order[i].id); picks.push((j + .5) / (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]];}
      return fresh(() => picks.shift()!);
    };
    const tens = '10♠ 11♠ 12♠ 13♠ 10♥', others = '11♥ 12♥ 13♥ 10♦ 11♦', low = '1♠ 2♥ 3♦ 4♣ 6♠';
    expect(deal(tens, low)).toMatchObject({winner: 0, scores: [2, 0], message: 'Natural Tonk! Your five cards total 50. You win 2 points.'});
    expect(deal(low, tens)).toMatchObject({winner: 1, scores: [0, 2], message: 'Natural Tonk for the computer! Its five cards total 50. The computer wins 2 points.'});
    expect(deal(tens, others)).toMatchObject({winner: 0, scores: [2, 0], message: 'Natural Tonk for both! Both hands total 50, and that tie goes to you. You win 2 points.'});
    expect(deal(low, '1♥ 2♠ 3♣ 4♦ 6♥').winner).toBeNull();
  });
  it('an empty stock is refilled from the discards, or the lower hand wins 1 point', () => {
    const refilled = draw(table('9♠', '8♥', {phase: 'draw', deck: [], discard: cards('2♠ 3♥ 4♦')}), 'stock');
    expect(refilled).toMatchObject({phase: 'action', reshuffles: 1, discard: cards('4♦')});
    expect(refilled.deck).toHaveLength(1);
    const empty = {phase: 'draw' as const, deck: [], discard: cards('4♦')};
    expect(draw(table('7♠', '8♥', empty), 'stock')).toMatchObject({winner: 0, scores: [1, 0]});
    expect(draw(table('9♠', '8♥', empty), 'stock')).toMatchObject({winner: 1, scores: [0, 1], message: 'The stock ran out, so the lower hand wins. You have 9 and the computer has 8. The computer wins 1 point.'});
    expect(draw(table('8♠', '8♥', empty), 'stock')).toMatchObject({winner: 0, message: 'The stock ran out. Both hands total 8, and that tie goes to you. You win 1 point.'});
  });
  it('a new round keeps the points', () => {
    const next = newRound({...fresh(() => .5, [4, 2], 3), phase: 'action', started: true});
    expect(next).toMatchObject({round: 4, started: false});
    if (next.phase === 'draw') expect(next.scores).toEqual([4, 2]);
  });
});

describe('Tonk computer', () => {
  it('gives the chance of a win from public cards', () => {
    // One unseen card must be above 1: of 49 unseen cards, three are aces.
    expect(knockOdds(table('1♠', '8♥', {discard: cards('9♣ 9♦')}))).toBeCloseTo(46 / 49, 10);
    // Of 1,225 unseen pairs, 76 total 5 or less.
    expect(knockOdds(table('5♠', '8♥ 9♥', {discard: cards('9♣')}))).toBeCloseTo(1 - 76 / 1225, 10);
  });
  it('decides the same when your hidden cards are swapped for others from the stock', () => {
    let decisions = 0, knocks = 0;
    for (let seed = 1; seed <= 400; seed++) {
      const random = seeded(seed);
      vi.spyOn(Math, 'random').mockImplementation(random);
      let s = fresh(random);
      while (s.phase !== 'round-end') {
        if (s.turn === 1) {
          // Any split of the unseen cards looks the same to the computer. Its next draw stays in place.
          const next = s.deck.at(-1), hidden = shuffle(random, [...s.hands[0], ...s.deck.slice(0, -1)]), count = s.hands[0].length;
          const other: State = {...s, hands: [hidden.slice(0, count), s.hands[1]], deck: next ? [...hidden.slice(count), next] : []};
          const a = computerStep(s), b = computerStep(other);
          expect([b.phase === 'round-end', b.hands[1], b.melds, b.discard, b.turn]).toEqual([a.phase === 'round-end', a.hands[1], a.melds, a.discard, a.turn]);
          decisions++;
          if (/knocked/.test(a.message)) knocks++;
        }
        s = autoStep(s);
      }
    }
    expect(decisions).toBeGreaterThan(2000);
    expect(knocks).toBeGreaterThan(100);
  });
  it('ends the standoffs that never ended: two equal low hands after a reshuffle', () => {
    const melds: State['melds'] = [[cards('2♠ 2♥ 2♣ 2♦')], [cards('1♥ 1♠ 1♦ 1♣')]];
    vi.spyOn(Math, 'random').mockImplementation(seeded(7));
    let s = table('3♠', '3♣', {melds, phase: 'draw'}), steps = 0;
    while (s.phase !== 'round-end' && steps < 1500) {s = autoStep(s); steps++;}
    expect(s.phase).toBe('round-end');
    expect(steps).toBeLessThan(100);
  });
  it('ends a round against a player who only draws and discards', () => {
    // Both hold a pair of 3s, whose sisters are all on the table or in the other hand.
    const melds: State['melds'] = [[cards('2♠ 2♥ 2♣ 2♦')], [cards('1♥ 1♠ 1♦ 1♣')]];
    for (const mine of ['never', 'auto']) {
      vi.spyOn(Math, 'random').mockImplementation(seeded(11));
      let s = table('3♥ 3♠', '3♣ 3♦', {melds, phase: 'draw'}), steps = 0;
      while (s.phase !== 'round-end' && steps < 1500) {
        s = s.turn || mine === 'auto' ? autoStep(s) : s.phase === 'draw' ? draw(s, 'stock') : discardCard(s, s.drawnId!);
        steps++;
      }
      expect(s.phase).toBe('round-end');
      expect(steps).toBeLessThan(500);
    }
  });
  it('knocks when the only card left cannot be discarded', () => {
    const s = computerStep(table('9♠', '6♦', {turn: 1, drawnDiscardId: '♦6'}));
    expect(s).toMatchObject({phase: 'round-end', winner: 1});
  });
  it('tells its whole turn at once', () => {
    let s = table('9♠ 10♦', '4♥ 4♠ 11♣ 12♥', {turn: 1, phase: 'draw', discard: cards('4♦'), message: 'You discarded the 4 of diamonds. The computer’s turn.'});
    s = computerStep(s);
    expect(s.message).toBe('You discarded the 4 of diamonds. The computer’s turn.');
    s = computerStep(computerStep(s));
    expect(s).toMatchObject({turn: 0, phase: 'draw', message: 'The computer took the 4 of diamonds, laid down three 4s and discarded the Jack of clubs. Your turn: draw a card.'});
    expect(s.events).toBeUndefined();
  });
  it('ends 3,000 seeded rounds within 1,500 steps, and never loses a card', () => {
    for (let seed = 1; seed <= 3000; seed++) {
      const random = seeded(seed);
      vi.spyOn(Math, 'random').mockImplementation(random);
      let s = fresh(random), steps = 0;
      while (s.phase !== 'round-end') {
        if (++steps > 1500) throw Error(`seed ${seed} does not end`);
        s = autoStep(s);
      }
      if (new Set(pack(s)).size !== 52) throw Error(`seed ${seed} lost a card`);
    }
  }, 60000);
  it('resumes a round saved by an older version', () => {
    const saved: State = JSON.parse(readFileSync('browser-tests/fixtures/tonk-save.json', 'utf8'));
    expect(saved).toMatchObject({phase: 'action', turn: 0});
    expect(saved.drawnId).toBeUndefined();
    const s = discardCard(saved, saved.hands[0][0].id);
    expect(computerStep(s)).toMatchObject({turn: 1, phase: 'action', scores: saved.scores});
    expect(new Set(pack(s)).size).toBe(52);
    expect(total(s.hands[0])).toBe(total(saved.hands[0]) - pip(saved.hands[0][0]));
  });
});

describe('A Tonk game', () => {
  const old = JSON.parse(readFileSync('browser-tests/fixtures/tonk-target-saves.json', 'utf8')) as Record<'below' | 'playing' | 'between', State>;
  /** One point for a knock, two for going out, on either side. */
  const win = (side: 0 | 1, bonus: number, more: Partial<State>) => {
    const low = bonus === 1 ? '1♠' : '9♠', hands = side ? ['13♦', low] : [low, '13♦'];
    const s = table(hands[0], hands[1], {turn: side, ...more});
    return bonus === 1 ? knock(s) : discardCard(s, '♠9');
  };

  it.each(targets)('to %i goes to the first side that reaches or passes it', target => {
    for (const side of [0, 1] as const) for (const [before, bonus] of [[2, 1], [1, 1], [2, 2], [1, 2]]) {
      const scores: State['scores'] = [target - 4, target - 4];
      scores[side] = target - before;
      const s = win(side, bonus, {scores, target}), won = bonus >= before;
      expect([s.winner, s.scores[side], gameWinner(s)]).toEqual([side, target - before + bonus, won ? side : null]);
      if (won) expect([newRound(s), computerStep(s), knock(s)]).toEqual([s, s, s]);
      else expect(newRound(s)).toMatchObject({round: 2, scores: s.scores, target});
    }
  });
  it('can end at the deal, with a natural Tonk', () => {
    const s = fresh(() => .2, [9, 3], 6);
    expect(s).toMatchObject({phase: 'round-end', winner: 0, scores: [11, 3]});
    expect(gameWinner(s)).toBe(0);
  });
  it('starts again at zero and keeps its target', () => {
    vi.spyOn(Math, 'random').mockReturnValue(.5);
    expect(newGame(20)).toMatchObject({target: 20, round: 1, scores: [0, 0], phase: 'draw'});
  });
  it('plays another round when an older save has a tie at the top', () => {
    const s = table('2♠', '3♠', {phase: 'round-end', winner: 0, scores: [12, 12]});
    expect(gameWinner(s)).toBeNull();
    expect(newRound(s).round).toBe(2);
  });
  it('goes on from saves without a target', () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(7));
    for (const s of Object.values(old)) expect([s.target, targetOf(s)]).toEqual([undefined, 10]);
    expect(gameWinner(old.below)).toBeNull();
    // Past the target in mid-round: the round is played to its end first.
    let s = old.playing;
    expect([s.scores, gameWinner(s)]).toEqual([[4, 11], null]);
    for (let n = 0; s.phase !== 'round-end' && n < 2000; n++) s = autoStep(s);
    expect(gameWinner(s)).toBe(1);
    expect(gameWinner(old.between)).toBe(1);
  });
  it('always ends, for each target', () => {
    vi.spyOn(Math, 'random').mockImplementation(seeded(11));
    for (const target of targets) {
      let s = newGame(target);
      for (let n = 0; gameWinner(s) === null && n < 50000; n++) s = s.phase === 'round-end' ? newRound(s) : autoStep(s);
      expect(s.scores[gameWinner(s)!]).toBeGreaterThanOrEqual(target);
      expect(s.scores[1 - gameWinner(s)!]).toBeLessThan(target);
    }
  });
});
