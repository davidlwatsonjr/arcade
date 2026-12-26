import { expect, test } from 'vitest';
import { canSetPhrase, cleanPhraseEntry } from './phrase';

test('phrase entry accepts ASCII letters and single spaces, filtering invalid input and paste', () => {
  expect(cleanPhraseEntry('  c@a7t   n-a!p  ')).toBe('CAT NAP ');
  expect(cleanPhraseEntry('cat\n\tßé_ nap')).toBe('CAT NAP');
  expect(cleanPhraseEntry('A'.repeat(40))).toBe('A'.repeat(32));
  expect(cleanPhraseEntry('  ')).toBe('');
  expect(canSetPhrase('CAT NAP ')).toBe(true);
  expect(canSetPhrase('A B')).toBe(false);
  expect(canSetPhrase('CAT!')).toBe(false);
  expect(canSetPhrase('A'.repeat(33))).toBe(false);
});
