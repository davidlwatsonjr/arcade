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

import games from '../game-catalog.json';
import { tags, matchesGame } from './tags';
import { multiplayerGames } from '../multiplayer/games';

test('all games have tags and can be searched by category, alias or capability',()=>{
  expect(games.every(g=>tags[g.slug])).toBe(true);
  const find = (q:string)=>games.filter(g=>matchesGame(g,q,multiplayerGames.has(g.slug))).map(g=>g.slug);
  expect(find('rps')).toEqual(['rock-paper-scissors']);
  expect(find('words with friends')).toContain('word-tiles');
  expect(find('word with friends')).toContain('word-tiles');
  expect(find('multiplayer words')).toEqual(['word-tiles','hangman']);
  expect(find('cards teams')).toContain('spades');
  expect(find('stratgey')).toContain('chess');
});
