import {readFileSync} from 'node:fs';
import {describe, expect, it} from 'vitest';
import {conceal, fresh, resultText, reveal, sizes, statusText, tick, won, type Size, type State} from './engine';

/** Tiles 1 and 2 match, then 3 and 4, and so on. */
const board = (size: Size, more: Partial<State> = {}): State => ({...fresh(size), cards: Array.from({length: size}, (_, i) => Math.floor(i / 2)), ...more});

describe.each(sizes)('Memory with %i tiles', size => {
  it('deals exactly one pair of each symbol', () => {
    const {cards} = fresh(size);
    expect(cards).toHaveLength(size);
    for (let i = 0; i < size / 2; i++) expect(cards.filter(card => card === i)).toHaveLength(2);
  });
  it('keeps a match open and counts one attempt', () => {
    const s = reveal(reveal(board(size), 2), 3);
    expect(s).toMatchObject({open: [], matched: [2, 3], moves: 1});
    expect(statusText(s)).toBe('Moon pair found. Choose another tile.');
  });
  it('shows a mismatch, refuses a third tile, then hides both', () => {
    const s = reveal(reveal(board(size), 0), 2);
    expect(s).toMatchObject({open: [0, 2], matched: [], moves: 1});
    expect(statusText(s)).toBe('Sun and Moon do not match.');
    expect(reveal(s, 5)).toBe(s);
    expect(conceal(s)).toMatchObject({open: [], matched: [], moves: 1});
    // The message stays until the next tile, so there is time to read or hear it.
    expect(statusText(conceal(s))).toBe('Sun and Moon do not match.');
    expect(statusText(reveal(conceal(s), 4))).toBe('Tile 5 is Star. Find its match.');
  });
  it('ignores the same tile twice and a matched tile', () => {
    const one = reveal(board(size), 0);
    expect(statusText(one)).toBe('Tile 1 is Sun. Find its match.');
    expect(reveal(one, 0)).toBe(one);
    const matched = reveal(one, 1);
    expect(reveal(matched, 1)).toBe(matched);
  });
  it('records one completion and keeps the best of each size', () => {
    const others = Object.fromEntries(sizes.filter(other => other !== size).map(other => [other, {moves: 99, seconds: 99, wins: 9}]));
    let s = board(size, {best: {...others, [size]: {moves: size, seconds: 1, wins: 4}}});
    for (let i = 0; i < size; i++) s = tick(reveal(s, i));
    expect(won(s)).toBe(true);
    expect(s.best).toEqual({...others, [size]: {moves: size / 2, seconds: 1, wins: 5}});
    expect(tick(s)).toBe(s);
    expect(reveal(s, 0)).toBe(s);
    expect(fresh(size, s.best).best).toEqual(s.best);
  });
});

describe('Memory', () => {
  it('writes results', () => {
    expect(resultText({moves: 6, seconds: 65})).toBe('6 attempts · 1:05');
    expect(resultText({moves: 1, seconds: 9})).toBe('1 attempt · 0:09');
  });
  it('resumes a mismatch saved by an older version', () => {
    const saved: State = JSON.parse(readFileSync('browser-tests/fixtures/memory-save.json', 'utf8'));
    expect(saved.last).toBeUndefined();
    expect(saved.open).toHaveLength(2);
    expect(conceal(saved)).toEqual({...saved, open: []});
    expect(statusText(conceal(saved))).toBe('Choose a face-down tile.');
  });
});
