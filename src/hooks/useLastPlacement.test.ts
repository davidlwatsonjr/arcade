import {expect, it} from 'vitest';
import {placement} from './useLastPlacement';

const X = 1, O = 2;
it('marks a single move, with or without flipped pieces', () => {
  expect(placement([0, 0, 0], [0, X, 0])).toBe(1);
  expect(placement([X, O, 0], [X, X, X])).toBe(2);
});
it('marks nothing when no single move explains the board', () => {
  expect(placement([X, 0, 0], [0, 0, 0])).toBe(-1);
  expect(placement([0, 0, 0], [X, O, 0])).toBe(-1);
  // A restored round that clears one piece and adds another.
  expect(placement([O, 0, X, X], [O, X, 0, X])).toBe(-1);
  expect(placement([X, O, 0], [O, O, X])).toBe(-1);
});
