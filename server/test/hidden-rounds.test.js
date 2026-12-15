import test from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { newMatch, change, view } from '../src/pilot/matches.mjs';

function joined(game) {
  const match = newMatch(game, 'host', 'Host', 'invite');
  change(match, 'guest', { type: 'join', invite: 'invite', name: 'Guest' });
  return match;
}
function move(match, player, target, revision = match.revision) {
  return change(match, player, { type: 'move', target, revision, actionId: randomUUID() });
}

test('Rock, Paper, Scissors hides the opponent choice and accepts simultaneous locking', () => {
  const match = joined('rock-paper-scissors');
  const revision = match.revision;
  move(match, 'host', 0, revision);
  assert.equal(view(match, 'guest').choice, null);
  assert.equal(view(match, 'guest').revealedChoices, null);
  assert.equal(view(match, 'guest').choices, undefined);
  assert.throws(() => move(match, 'host', 1), { status: 409 });
  move(match, 'guest', 2, revision);
  assert.deepEqual(view(match, 'guest').revealedChoices, { 1: 0, 2: 2 });
  assert.equal(match.outcome, 1);
});

test('Hangman keeps the answer private until solved and leaves guessing to the guest', () => {
  const match = joined('hangman');
  assert.throws(() => move(match, 'guest', 'CAT'), { status: 409 });
  move(match, 'host', 'CAT');
  assert.equal(view(match, 'guest').word, '___');
  assert.equal(view(match, 'guest').secretWord, undefined);
  move(match, 'guest', 'C');
  assert.equal(view(match, 'guest').word, 'C__');
  assert.throws(() => move(match, 'guest', 'C'), { status: 409 });
  move(match, 'guest', 'A');
  move(match, 'guest', 'T');
  assert.equal(view(match, 'guest').word, 'CAT');
  assert.equal(match.outcome, 2);
});
