import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { advance, movesFor, quietLimit } from '../src/checkers/engine.mjs';
import { checkers } from '../src/checkers/match.mjs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

// '.' empty, m and k: man and king of seat 1, c and q: man and king of seat 2. Seat 1 moves up.
const pieces = { m: 1, k: 2, c: -1, q: -2 };
const board = (...rows) => Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => pieces[rows[r]?.[c]] ?? 0));
// The same position for the other seat: turned around, with the colors swapped.
const turned = ([...rows]) => rows.reverse().map(row => [...row].reverse().map(piece => piece ? -piece : 0));
const across = path => path.map(([r, c]) => [7 - r, 7 - c]);
const seats = [
  { seat: 1, side: 1, see: value => value, path: value => value },
  { seat: 2, side: -1, see: turned, path: across },
];
// Every position is played through the real match rules, once from each seat.
function matchAt(position, side, extra = {}) {
  const match = newMatch('checkers', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  match.gameState = JSON.stringify({ board: position, turn: side, forced: null, finished: 0, ...extra });
  match.turn = side === 1 ? 1 : 2;
  return match;
}
const act = (match, seat, path) => change(match, ['one', 'two'][seat - 1],
  { type: 'move', revision: match.revision, actionId: randomUUID(), target: { kind: 'move', path } });
function refused(match, seat, path, status = 409) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, path), error => error.status === status, JSON.stringify(path));
  assert.deepEqual(match, stored);
}
const state = match => JSON.parse(match.gameState);
const bothSee = match => ['one', 'two'].map(uid => { const { gameView, outcome, finishReason } = view(match, uid); return { gameView, outcome, finishReason }; });

for (const { seat, side, see, path } of seats) {
  const at = (rows, extra) => matchAt(see(board(...rows)), side, extra);

  test(`seat ${seat}: a mandatory capture cannot be ignored`, () => {
    const match = at(['........', '........', '........', '........', '.c......', 'm.....m.']);
    refused(match, seat, path([[5, 6], [4, 5]]));
    act(match, seat, path([[5, 0], [3, 2]]));
    assert.equal(state(match).finished, side);
  });

  test(`seat ${seat}: a chain must be played to its end, in one action`, () => {
    const rows = ['.......c', '..c.....', '........', '..c.....', '........', '..c.....', '.m......'];
    const match = at(rows), whole = [[6, 1], [4, 3], [2, 1], [0, 3]];
    refused(match, seat, path(whole.slice(0, 2)));
    refused(match, seat, path(whole.slice(0, 3)));
    refused(match, seat, path([...whole, [1, 2]]));
    refused(match, seat, path([whole[0], whole[2]]));
    act(match, seat, path(whole));
    const { last, board: after, turn } = view(match, 'one').gameView;
    assert.deepEqual(last, { seat, path: path(whole), captured: path([[5, 2], [3, 2], [1, 2]]) });
    assert.equal(after.flat().filter(piece => Math.sign(piece) === -side).length, 1);
    assert.equal(turn, 3 - seat);
    // One turn is one event, however many jumps it had.
    assert.deepEqual(match.events.map(event => event.type), ['joined', 'moved']);
  });

  test(`seat ${seat}: either branch of a chain may be taken`, () => {
    for (const [end, left] of [[[2, 1], [3, 4]], [[2, 5], [3, 2]]]) {
      const match = at(['.......c', '........', '........', '..c.c...', '........', '..c.....', '.m......']);
      refused(match, seat, path([[6, 1], [4, 3]]));
      act(match, seat, path([[6, 1], [4, 3], end]));
      const [[r, c]] = path([left]);
      assert.equal(state(match).board[r][c], -side);
    }
  });

  test(`seat ${seat}: a king may jump in a circle back to where it started`, () => {
    const match = at(['.......c', '........', '.c.c....', '........', '.c.c....', '..k.....']);
    const circle = [[5, 2], [3, 4], [1, 2], [3, 0], [5, 2]];
    refused(match, seat, path(circle.slice(0, 4)));
    act(match, seat, path(circle));
    const [[r, c]] = path([[5, 2]]);
    assert.equal(state(match).board[r][c], 2 * side);
    assert.equal(state(match).board.flat().filter(Boolean).length, 2);
  });

  test(`seat ${seat}: crowning ends the turn in the middle of a chain`, () => {
    const match = at(['........', '..c.c...', '........', '..c.....', '...m....']);
    refused(match, seat, path([[4, 3], [2, 1], [0, 3], [2, 5]]));
    act(match, seat, path([[4, 3], [2, 1], [0, 3]]));
    const [[r, c]] = path([[0, 3]]);
    assert.equal(state(match).board[r][c], 2 * side);
    assert.equal(match.turn, 3 - seat);
  });

  test(`seat ${seat}: wins when the opponent has pieces but no move`, () => {
    const match = at(['........', '........', '........', '........', '........', 'c.......', '.m......', '..m...m.']);
    act(match, seat, path([[7, 6], [6, 7]]));
    for (const seen of bothSee(match)) {
      assert.deepEqual([seen.outcome, seen.finishReason, seen.gameView.result], [seat, 'played', seat]);
      assert.ok(seen.gameView.board.flat().some(piece => Math.sign(piece) === -side));
    }
  });

  test(`seat ${seat}: cannot move for the opponent, backwards, or from an empty square`, () => {
    const match = at(['........', '.c......', '........', '........', '........', '....m...']);
    for (const wrong of [[[1, 1], [2, 0]], [[5, 4], [6, 5]], [[3, 3], [2, 2]], [[5, 4], [5, 4]], [[5, 4], [3, 2]]]) refused(match, seat, path(wrong));
    refused(match, 3 - seat, path([[1, 1], [2, 0]]));
  });
}

const kings = () => matchAt(board('.q......', '........', '........', '........', '........', '........', '........', '......k.'), 1);
const lap = [[1, [[7, 6], [6, 5]]], [2, [[0, 1], [1, 2]]], [1, [[6, 5], [7, 6]]], [2, [[1, 2], [0, 1]]]];

test('the third time a position comes up is a draw, and the second is not', () => {
  const match = kings();
  for (const move of [...lap, ...lap].slice(0, -1)) act(match, ...move);
  assert.equal(match.outcome, null);
  act(match, ...lap.at(-1));
  const [one, two] = bothSee(match);
  assert.deepEqual(one, two);
  assert.deepEqual([one.outcome, one.finishReason, one.gameView.result, one.gameView.drawn], ['draw', 'played', 'draw', 'repetition']);
  assert.equal(match.events.at(-1).type, 'finished');
});

test('forty moves each without progress is a draw, and one fewer is not', () => {
  const match = kings();
  match.gameState = JSON.stringify({ ...state(match), quiet: quietLimit - 2, seen: {} });
  act(match, 1, [[7, 6], [6, 5]]);
  assert.equal(match.outcome, null);
  act(match, 2, [[0, 1], [1, 2]]);
  const [one, two] = bothSee(match);
  assert.deepEqual(one, two);
  assert.deepEqual([one.outcome, one.gameView.drawn], ['draw', 'moves']);
});

// Repeatable choices, without Math.random.
function choices(seed) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}
function randomTurn({ board: squares, turn }, random) {
  let game = { board: squares, turn: turn === 1 ? 1 : -1, forced: null, finished: 0 }, path;
  do {
    const moves = movesFor(game.board, game.turn, game.forced ?? undefined), move = moves[Math.floor(random() * moves.length)];
    path = path ? [...path, move.to] : [move.from, move.to];
    game = advance(game, move);
  } while (game.forced);
  return path;
}

test('two kings never play for ever', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const match = kings(), random = choices(seed);
    let turns = 0;
    while (match.outcome === null) { act(match, match.turn, randomTurn(view(match, 'one').gameView, random)); turns++; }
    assert.ok(turns <= quietLimit, String(turns));
  }
});

test('guests play whole matches through the API, and a rematch swaps seats', async t => {
  const api = await setup(t);
  await api.subscribe('a'); await api.subscribe('b');
  for (let seed = 1; seed <= 3; seed++) {
    const { id } = await api.start('checkers'), random = choices(seed);
    let match = api.stored(id), turns = 0;
    while (match.outcome === null) {
      const letter = match.turn === 1 ? 'a' : 'b', other = match.turn === 1 ? 'b' : 'a';
      const before = await api.ok(letter, '/matches/' + id), path = randomTurn(before.gameView, random), target = { kind: 'move', path };
      assert.equal(before.canAct, true);
      assert.equal((await api.ok(other, '/matches/' + id)).canAct, false);
      assert.equal((await api.act(other, id, target)).status, 409);
      const actionId = randomUUID(), { revision } = match;
      assert.equal((await api.act(letter, id, target, { actionId })).status, 200);
      match = api.stored(id); turns++;
      // Sending the same action again changes nothing.
      assert.equal((await api.act(letter, id, target, { actionId, revision })).status, 200);
      assert.deepEqual(api.stored(id), match);
      assert.deepEqual(match.events.at(-1).revision, match.revision);
    }
    assert.ok(turns > 10);
    assert.equal(match.finishReason, 'played');
    const [one, two] = await Promise.all(['a', 'b'].map(letter => api.ok(letter, '/matches/' + id)));
    for (const field of ['outcome', 'finishReason', 'gameView']) assert.deepEqual(one[field], two[field]);
    assert.equal((await api.ok('a', '/matches')).find(item => item.id === id).gameView, undefined);
    const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
    assert.deepEqual([rematch.id, rematch.seat, rematch.canAct], [rematchId(id), 2, false]);
    assert.deepEqual(rematch.gameView.board, checkers.create().board);
  }
});

test('malformed turns are refused without a change or a server error', async t => {
  const api = await setup(t), { id } = await api.start('checkers'), before = api.stored(id);
  const path = [[5, 0], [4, 1]];
  for (const target of [null, 5, [], {}, path, { path }, { kind: 'move' }, { kind: 'draw', path }, { kind: 'move', path, board: [] }, { kind: 'move', path: [] },
    { kind: 'move', path: [[5, 0]] }, { kind: 'move', path: 'ab' }, { kind: 'move', path: [[5, 0], null] }, { kind: 'move', path: [[5, 0], [4]] },
    { kind: 'move', path: [[5, 0], [4, 8]] }, { kind: 'move', path: [[5, 0], [-1, 1]] }, { kind: 'move', path: [[5, 0], [4, 1.5]] },
    { kind: 'move', path: [[5, 0], ['4', '1']] }, { kind: 'move', path: [[5, 0], [4, [1]]] }, { kind: 'move', path: Array(14).fill([5, 0]) },
    { kind: 'move', path: { 0: [5, 0], 1: [4, 1], length: 2 } }]) assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act('a', id, { kind: 'move', path: [[5, 0], [3, 2]] })).status, 409);
  assert.equal((await api.act('a', id, { kind: 'move', path }, { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, { kind: 'move', path })).status, 404);
  assert.deepEqual(api.stored(id), before);
});

test('resigning shows the winner without a reason from the rules', async t => {
  const api = await setup(t), { id } = await api.start('checkers');
  await api.ok('a', '/matches/' + id, { type: 'resign', revision: 1, actionId: randomUUID() });
  const match = await api.ok('b', '/matches/' + id);
  assert.deepEqual([match.outcome, match.finishReason, match.gameView.result, match.canAct], [2, 'resigned', null, false]);
});

test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Checkers. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(new URL('./fixtures/checkers-match.json', import.meta.url), 'utf8'));
  match.updated = Date.now();
  const { gameView } = view(match, 'one'), random = choices(1);
  assert.deepEqual([gameView.turn, gameView.result, gameView.last.seat], [match.turn, null, 3 - match.turn]);
  while (match.outcome === null) act(match, match.turn, randomTurn(view(match, 'one').gameView, random));
  assert.equal(match.finishReason, 'played');
});
