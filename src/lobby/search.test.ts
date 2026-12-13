import {expect, test} from 'vitest';
import {matchesTitle} from './search';

test('matches partial, punctuated and case-insensitive game titles', () => {
  expect(matchesTitle('Tic-Tac-Toe', 'TIC TAC')).toBe(true);
  expect(matchesTitle('Connect Four', 'nect fo')).toBe(true);
  expect(matchesTitle('Reversi', '')).toBe(true);
});

test('allows one typo in longer words and excludes unrelated titles', () => {
  expect(matchesTitle('Connect Four', 'conect fuor')).toBe(true);
  expect(matchesTitle('Connect Four', 'connekt')).toBe(true);
  expect(matchesTitle('Connect Four', 'connecct')).toBe(true);
  expect(matchesTitle('Connect Four', 'chess')).toBe(false);
  expect(matchesTitle('Connect Four', 'xx')).toBe(false);
});
