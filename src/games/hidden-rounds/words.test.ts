import { expect, it, vi } from 'vitest';
import { drawWord, firstRound, saveHistory, words } from './words';

it('draws every playable word once and avoids an immediate repeat at rollover', () => {
  expect(words.length).toBeGreaterThan(250);
  expect(words.every(word => /^[A-Z]{4,10}$/.test(word))).toBe(true);
  let history: string[] = [];
  for (let i = 0; i < words.length; i++) history = drawWord(history).history;
  expect(new Set(history).size).toBe(words.length);
  const next = drawWord(history);
  expect(history.slice(-30)).not.toContain(next.answer);
  expect(next.history).toEqual([next.answer]);
});

it('continues the cycle after reload', () => {
  let saved = '';
  vi.stubGlobal('localStorage', {
    setItem: (_: string, value: string) => { saved = value; },
    getItem: () => saved
  });
  try {
    saveHistory(words.slice(1));
    expect(firstRound().answer).toBe(words[0]);
  } finally {
    vi.unstubAllGlobals();
  }
});
