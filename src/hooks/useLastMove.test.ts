import {expect, it} from 'vitest';
import {lastMove} from './useLastMove';

const X = 1, O = 2;
it('marks a single move, with or without flipped pieces', () => {
  expect(lastMove([0, 0, 0], [0, X, 0])).toEqual({last: 1, flipped: []});
  expect(lastMove([X, O, 0], [X, X, X])).toEqual({last: 2, flipped: [1]});
});
it('marks nothing when no single move explains the board', () => {
  expect(lastMove([X, 0, 0], [0, 0, 0])).toEqual({last: -1, flipped: []});
  expect(lastMove([0, 0, 0], [X, O, 0])).toEqual({last: -1, flipped: []});
  // A restored round that clears one piece and adds another.
  expect(lastMove([O, 0, X, X], [O, X, 0, X])).toEqual({last: -1, flipped: []});
  expect(lastMove([X, O, 0], [O, O, X])).toEqual({last: -1, flipped: []});
});
