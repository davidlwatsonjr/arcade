import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { change, listMatches, view } from '../src/pilot/matches.mjs';

// Stored matches, responses and events of the six original games, recorded from
// main 4a14aa7 before the shared game list existed. Never re-record them to make
// a change pass: players' stored matches look like this.
const recorded = JSON.parse(readFileSync(new URL('./fixtures/current-matches.json', import.meta.url)));
const plain = value => JSON.parse(JSON.stringify(value));

for (const { game, start, joined, steps } of recorded) {
  test(`stored ${game} match plays on with the same stored fields, responses and events`, t => {
    t.mock.method(Date, 'now', () => now);
    let now = joined.now, match;
    if (start) {
      match = plain(start);
      change(match, 'guest-g', { type: 'join', invite: 'link', name: 'Guest' });
      assert.deepEqual(plain(match), joined.stored);
    }
    match = plain(joined.stored);
    for (const step of steps) {
      if (step.resume) match = plain(step.resume);
      now = step.now;
      change(match, step.uid, plain(step.action));
      assert.deepEqual(plain(match), step.stored);
      // Every step also loads from storage.
      match = plain(step.stored);
      for (const player of ['h', 'g']) {
        assert.deepEqual(plain(view(match, 'guest-' + player)), step.views[player]);
        if (step.lists) assert.deepEqual(plain(listMatches([match], 'guest-' + player)), step.lists[player]);
      }
    }
    assert.notEqual(match.outcome, null);
  });
}
