import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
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

// The solo game's tests run the same cases, so solo and match rules cannot drift apart.
const cases = JSON.parse(readFileSync(new URL('./reversi-cases.json', import.meta.url), 'utf8'));
const seat = mark => mark === 'X' ? 1 : mark === 'O' ? 2 : 0;
for (const { name, board, turn, legal, moves } of cases) test('Reversi: ' + name, () => {
  const match = { board: [...board.join('')].map(seat), turn: seat(turn), outcome: null };
  if (legal) assert.deepEqual(match.board.flatMap((_, at) => captures(match.board, at, match.turn).length ? [at] : []), legal);
  for (const move of moves) {
    const mover = match.turn, before = [...match.board];
    assert.deepEqual(captures(before, move.at, mover).sort((a, b) => a - b), move.flips);
    assert.ok(playReversi(match, move.at, mover));
    assert.deepEqual(match.board, before.map((disc, at) => at === move.at || move.flips.includes(at) ? mover : disc));
    assert.equal(match.outcome, move.result ? move.result === 'draw' ? 'draw' : seat(move.result) : null);
    if (move.turn) assert.equal(match.turn, seat(move.turn));
    if (move.passed) assert.equal(match.turn, 3 - seat(move.passed));
  }
});
