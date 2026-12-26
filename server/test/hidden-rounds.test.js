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

test('Hangman accepts short phrases, reveals spaces automatically and solves repeated letters', () => {
  const match = joined('hangman');
  assert.equal(view(match, 'guest').word, '');
  move(match, 'host', 'CAT NAP');
  assert.equal(view(match, 'host').word, 'CAT NAP');
  assert.equal(view(match, 'guest').word, '___ ___');
  assert.equal(view(match, 'guest').secretWord, undefined);
  for (const invalid of [' ', 'AA', 'A\n', '1', 'a']) {
    assert.throws(() => move(match, 'guest', invalid), { status: 409 });
  }
  assert.throws(() => move(match, 'host', 'A'), { status: 409 });
  move(match, 'guest', 'A');
  assert.equal(view(match, 'guest').word, '_A_ _A_');
  for (const letter of ['C', 'T', 'N', 'P']) move(match, 'guest', letter);
  assert.equal(match.outcome, 2);
  assert.equal(view(match, 'guest').word, 'CAT NAP');
});

test('Hangman enforces canonical phrases and the length limit at the API boundary', () => {
  const match = joined('hangman');
  for (const invalid of ['CA', 'A B', '   ', ' CAT', 'CAT ', 'CAT  NAP', 'CAT-NAP', 'CAT 2', 'CAT\tNAP', 'CAT\nNAP', 'cat', 'A'.repeat(33)]) {
    assert.throws(() => move(match, 'host', invalid), { status: 409 });
    assert.equal(view(match, 'guest').word, '');
  }
  move(match, 'host', 'A'.repeat(32));
  assert.equal(view(match, 'guest').word, '_'.repeat(32));
});

test('Hangman reveals the phrase after six distinct incorrect guesses', () => {
  const match = joined('hangman');
  move(match, 'host', 'CAT NAP');
  for (const letter of ['B', 'D', 'E', 'F', 'G', 'H']) move(match, 'guest', letter);
  assert.equal(match.outcome, 1);
  assert.equal(view(match, 'guest').word, 'CAT NAP');
});
