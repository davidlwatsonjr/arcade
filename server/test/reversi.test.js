import { test } from 'node:test';
import assert from 'node:assert/strict';
import { change, newMatch } from '../src/pilot/matches.mjs';
import { captures, playReversi } from '../src/pilot/reversi.mjs';

test('Reversi validates and flips moves through the match action', () => {
  const match = newMatch('reversi', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', invite: 'invite', name: 'Two' });
  const move = { type: 'move', revision: match.revision, actionId: '1'.repeat(36) };
  assert.throws(() => change(match, 'one', { ...move, target: 0 }), /unavailable/);
  const target = match.board.findIndex((_, index) => captures(match.board, index, 1).length);
  change(match, 'one', { ...move, target });
  assert.equal(match.board.filter(disc => disc === 1).length, 4);
  assert.equal(match.turn, 2);
  assert.equal(match.events.at(-1).type, 'moved');
});

test('Reversi skips a player without a move and finishes when both are blocked', () => {
  const board = Array(64).fill(1);
  board[1] = board[4] = 2;
  board[2] = board[5] = 0;
  const match = { board, turn: 1, outcome: null };
  assert.ok(playReversi(match, 2, 1));
  assert.equal(match.turn, 1);
  assert.equal(match.outcome, null);
  assert.ok(playReversi(match, 5, 1));
  assert.equal(match.outcome, 1);
  assert.equal(match.finishReason, 'played');
});
