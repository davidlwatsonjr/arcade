import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { replay } from '../src/chess/engine.mjs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const list = text => text ? text.split(' ') : [];
// A match in which these moves were already played.
function matchAfter(text) {
  const moves = list(text), match = newMatch('chess', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  match.gameState = JSON.stringify({ moves, result: null });
  match.turn = moves.length % 2 + 1;
  return match;
}
// Moves are written from-to, such as 'e2e4', with the new piece last in a promotion: 'b7a8n'.
const action = move => ({ kind: 'move', from: move.slice(0, 2), to: move.slice(2, 4), ...(move[4] ? { promotion: move[4] } : {}) });
const act = (match, seat, move) => change(match, ['one', 'two'][seat - 1],
  { type: 'move', revision: match.revision, actionId: randomUUID(), target: action(move) });
function refused(match, seat, move, status = 409) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, move), error => error.status === status, move);
  assert.deepEqual(match, stored, move);
}
const bothSee = match => {
  const [one, two] = ['one', 'two'].map(uid => view(match, uid));
  for (const field of ['gameView', 'outcome', 'finishReason', 'turn']) assert.deepEqual(one[field], two[field]);
  return one;
};
const last = match => bothSee(match).gameView.moves.at(-1);

test('White is seat 1 and starts; nobody moves the other color or out of turn', () => {
  const match = matchAfter('');
  assert.deepEqual(bothSee(match).gameView, { moves: [], turn: 1, result: null });
  refused(match, 2, 'e7e5');
  refused(match, 1, 'e7e5');
  refused(match, 1, 'e3e4');
  refused(match, 1, 'e2e5');
  refused(match, 1, 'e2e2');
  act(match, 1, 'e2e4');
  refused(match, 1, 'd2d4');
  refused(match, 2, 'd2d4');
  act(match, 2, 'e7e5');
  assert.deepEqual(bothSee(match).gameView, { moves: ['e4', 'e5'], turn: 1, result: null });
});

for (const [name, played, seat, move, san] of [
  ['White castles kingside', 'e4 e5 Nf3 Nf6 Bc4 Bc5', 1, 'e1g1', 'O-O'],
  ['Black castles kingside', 'e4 e5 Nf3 Nf6 Bc4 Bc5 O-O', 2, 'e8g8', 'O-O'],
  ['White castles queenside', 'd4 d5 Nc3 Nc6 Bf4 Bf5 Qd2 Qd7', 1, 'e1c1', 'O-O-O'],
  ['Black castles queenside', 'd4 d5 Nc3 Nc6 Bf4 Bf5 Qd2 Qd7 O-O-O', 2, 'e8c8', 'O-O-O'],
  ['White captures en passant', 'e4 a6 e5 d5', 1, 'e5d6', 'exd6'],
  ['Black captures en passant', 'a3 e5 a4 e4 d4', 2, 'e4d3', 'exd3'],
  ['White underpromotes', 'a4 b5 axb5 a6 bxa6 Bb7 axb7 h6', 1, 'b7a8n', 'bxa8=N'],
  ['Black underpromotes', 'g4 h5 a3 hxg4 h3 gxh3 Bg2 hxg2 a4', 2, 'g2h1r', 'gxh1=R'],
]) test(name, () => {
  const match = matchAfter(played);
  refused(match, 3 - seat, move);
  act(match, seat, move);
  const seen = bothSee(match);
  assert.deepEqual([seen.gameView.moves, seen.turn, seen.outcome], [[...list(played), san], 3 - seat, null]);
});

test('castling and en passant are refused once the chance has gone', () => {
  refused(matchAfter('e4 e5 Nf3 Nf6 Bc4 Bc5 Ke2 Ke7 Ke1 Ke8'), 1, 'e1g1');
  refused(matchAfter('e4 e5 Nf3 Nf6 Bc4 Bc5 Ke2 Ke7 Ke1 Ke8 a3'), 2, 'e8g8');
  refused(matchAfter('e4 a6 e5 d5 a3 h6'), 1, 'e5d6');
  refused(matchAfter('a3 e5 a4 e4 d4 h6 h3'), 2, 'e4d3');
});

test('a move that leaves your own king in check is refused', () => {
  const white = matchAfter('e4 e5 d4 Bb4+');
  refused(white, 1, 'a2a3');
  act(white, 1, 'b1c3');
  act(white, 2, 'a7a6');
  refused(white, 1, 'c3d5'); // The knight now shields the king.
  const black = matchAfter('e4 e5 a3 d5 Bb5+');
  refused(black, 2, 'a7a6');
  act(black, 2, 'b8c6');
  act(black, 1, 'a3a4');
  refused(black, 2, 'c6d4');
});

for (const [seat, played, push] of [[1, 'a4 b5 axb5 a6 bxa6 Bb7 axb7 h6', 'b7a8'], [2, 'g4 h5 a3 hxg4 h3 gxh3 Bg2 hxg2 a4', 'g2h1']])
  test(`seat ${seat}: a promotion needs a piece, and no other move takes one`, () => {
    const match = matchAfter(played);
    refused(match, seat, push);
    for (const piece of ['k', 'p', 'Q', 'x']) refused(match, seat, push + piece, 400);
    refused(match, seat, seat === 1 ? 'b2b3q' : 'a7a6q');
    for (const [piece, letter] of [['q', 'Q'], ['r', 'R'], ['b', 'B'], ['n', 'N']]) {
      const next = structuredClone(match);
      act(next, seat, push + piece);
      assert.match(last(next), new RegExp('=' + letter));
    }
  });

// Knights and rooks walk until a hundred moves in a row had no capture and no pawn move. No position comes up three times.
function quiet(moves) {
  const game = new Chess(), seen = new Map();
  const key = () => game.fen().split(' ').slice(0, 4).join(' ');
  const count = () => seen.set(key(), (seen.get(key()) ?? 0) + 1);
  count();
  for (const move of moves) { game.move(move); count(); }
  while (!game.isDrawByFiftyMoves()) {
    const next = game.moves({ verbose: true }).find(move => {
      if (move.piece === 'p' || move.captured) return false;
      const at = move.after.split(' ').slice(0, 4).join(' ');
      return (seen.get(at) ?? 0) < 2 && !/[+#]/.test(move.san);
    });
    game.move(next.san);
    count();
  }
  return game.history({ verbose: true }).map(move => [move.san, move.from + move.to]);
}
const untilLast = moves => [moves.slice(0, -1).map(([san]) => san).join(' '), moves.at(-1)[1]];
const endings = [
  ['checkmate by White', 'e4 e5 Bc4 Nc6 Qh5 Nf6', 'h5f7', 1, 'checkmate'],
  ['checkmate by Black', 'f3 e5 g4', 'd8h4', 2, 'checkmate'],
  ['stalemate', 'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6', 'c8e6', 'draw', 'stalemate'],
  ['a third repetition by White', 'e4 Nf6 Nf3 Ng8 Ng1 Nf6 Nf3 Ng8', 'f3g1', 'draw', 'threefold repetition'],
  ['a third repetition by Black', 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1', 'f6g8', 'draw', 'threefold repetition'],
  ['two kings left by White', 'g4 a5 b3 Ra7 Bb2 e5 Bxe5 a4 Bxc7 axb3 Bxd8 bxc2 Qxc2 Kxd8 Qxh7 Rxa2 Qxg7 Rxd2 Kxd2 Rxh2 Qxf7 Rxh1 Qxd7+ Nxd7 Ra2 Rxg1 Na3 Bxa3 Rxa3 Rxg4 e4 Rxe4 Ra1 Nb6 Bg2 Re5 Bxb7 Bxb7 Rc1 Nf6 Rd1 Ke8 Kc2 Re3 fxe3 Be4+ Rd3 Bxd3+ Kxd3 Nfd5 Ke4 Nxe3', 'e4e3', 'draw', 'insufficient material'],
  ['one knight left by Black', 'c3 a5 b4 axb4 cxb4 Rxa2 Rxa2 e5 Ra5 Bxb4 Rxe5+ Ne7 Rxe7+ Bxe7 Qb3 Rf8 Qxb7 Bxb7 h4 Bxg2 Bxg2 Bxh4 Rxh4 Qxh4 Ba8 Qxf2+ Kxf2 c5 Na3 f5 e4 fxe4+ Kg2 c4 Nxc4 g6 Bxe4 Rh8 Bxg6+ hxg6 Nh3 Rxh3 Kxh3 Na6 Nb6 g5 Nxd7 Kxd7 d3 Nb4 Bxg5 Nxd3 Bf4', 'd3f4', 'draw', 'insufficient material'],
  ['fifty quiet moves each, ended by Black', ...untilLast(quiet([])), 'draw', 'fifty-move rule'],
  ['fifty quiet moves each, ended by White', ...untilLast(quiet(['e4'])), 'draw', 'fifty-move rule'],
];
for (const [name, played, move, result, reason] of endings) test('both seats see why it ended: ' + name, () => {
  const match = matchAfter(played), seat = match.turn;
  assert.equal(bothSee(match).outcome, null);
  act(match, seat, move);
  const seen = bothSee(match);
  assert.deepEqual([seen.outcome, seen.finishReason, seen.gameView.result, seen.gameView.reason, seen.canAct], [result, 'played', result, reason, false]);
  assert.equal(match.events.at(-1).type, 'finished');
});

test('the fifty-move count starts again after a pawn move', () => {
  const [moves] = untilLast(quiet([])), match = matchAfter(moves);
  const push = replay(list(moves)).moves({ verbose: true }).find(move => move.piece === 'p');
  act(match, 2, push.from + push.to);
  assert.equal(bothSee(match).outcome, null);
});

// Repeatable choices, without Math.random.
function choices(seed) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}
const pick = (moves, random) => {
  const options = new Chess();
  for (const move of moves) options.move(move);
  const legal = options.moves({ verbose: true }), move = legal[Math.floor(random() * legal.length)];
  return move.from + move.to + (move.promotion ?? '');
};

test('a match of 300 moves and more stays small and quick', () => {
  const random = choices(7), game = new Chess();
  // No captures while there is a choice, so the game stays long and the board full.
  for (let seed = 1; game.history().length < 300; seed++) {
    if (game.isGameOver()) game.reset();
    const legal = game.moves(), calm = legal.filter(move => !move.includes('x')), from = calm.length ? calm : legal;
    game.move(from[Math.floor(random() * from.length)]);
  }
  const match = matchAfter(game.history().join(' '));
  const spent = Array.from({ length: 5 }, () => {
    const copy = structuredClone(match), move = pick(game.history(), random), start = performance.now();
    act(copy, copy.turn, move);
    return performance.now() - start;
  }).sort((a, b) => a - b);
  assert.ok(spent[2] < 100, `a move after 300 took ${spent[2].toFixed(1)} ms`);
  act(match, match.turn, pick(game.history(), random));
  // A document may hold 1 MiB.
  assert.ok(JSON.stringify(match).length < 50_000, `stored ${JSON.stringify(match).length}`);
  assert.ok(JSON.stringify(view(match, 'one')).length < 50_000);
});

test('guests play a whole match through the API, and a rematch swaps colors', async t => {
  const api = await setup(t), { id } = await api.start('chess'), random = choices(3);
  const script = [['a', 'e2e4'], ['b', 'e7e5'], ['a', 'f1c4'], ['b', 'b8c6'], ['a', 'd1h5'], ['b', 'g8f6'], ['a', 'h5f7']];
  for (const [who, move] of script) {
    const other = who === 'a' ? 'b' : 'a';
    const [mine, theirs] = await Promise.all([who, other].map(letter => api.ok(letter, '/matches/' + id)));
    assert.deepEqual(mine.gameView, theirs.gameView);
    assert.deepEqual([mine.canAct, theirs.canAct], [true, false]);
    assert.equal((await api.act(other, id, action(pick(mine.gameView.moves, random)))).status, 409);
    const actionId = randomUUID(), { revision } = api.stored(id);
    assert.equal((await api.act(who, id, action(move), { actionId })).status, 200);
    const stored = api.stored(id);
    // Sending the same action again changes nothing.
    assert.equal((await api.act(who, id, action(move), { actionId, revision })).status, 200);
    assert.deepEqual(api.stored(id), stored);
  }
  const ended = await api.ok('b', '/matches/' + id);
  assert.deepEqual([ended.outcome, ended.gameView.reason, ended.gameView.moves.at(-1)], [1, 'checkmate', 'Qxf7#']);
  assert.equal((await api.ok('a', '/matches')).find(item => item.id === id).gameView, undefined);
  const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
  assert.deepEqual([rematch.id, rematch.seat, rematch.canAct, rematch.gameView.moves], [rematchId(id), 2, false, []]);
});

test('malformed moves are refused without a change or a server error', async t => {
  const api = await setup(t), { id } = await api.start('chess'), stored = api.stored(id);
  const good = { kind: 'move', from: 'e2', to: 'e4' };
  for (const target of [null, 0, 'e4', [], {}, { from: 'e2', to: 'e4' }, { kind: 'move', san: 'e4' }, { kind: 'move', from: 'e2' }, { ...good, kind: 'mark' },
    { ...good, san: 'e4' }, { ...good, from: 'E2' }, { ...good, from: 'i2' }, { ...good, to: 'e9' }, { ...good, to: 'e4 ' }, { ...good, to: 'e4\n' }, { ...good, to: '--' },
    { ...good, from: ['e2'] }, { ...good, from: 12 }, { ...good, promotion: null }, { ...good, promotion: '' }, { ...good, promotion: 'king' }, { ...good, promotion: ['q'] }])
    assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act('a', id, good, { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, good)).status, 404);
  assert.deepEqual(api.stored(id), stored);
});

test('resigning shows the winner without a result from the rules', async t => {
  const api = await setup(t), { id } = await api.start('chess');
  await api.ok('a', '/matches/' + id, { type: 'resign', revision: 1, actionId: randomUUID() });
  const match = await api.ok('b', '/matches/' + id);
  assert.deepEqual([match.outcome, match.finishReason, match.gameView.result, match.canAct], [2, 'resigned', null, false]);
});

test('solo and the API use the same exact version of chess.js', () => {
  const [app, api] = ['../../package.json', '../package.json'].map(path => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8')).dependencies['chess.js']);
  assert.match(api, /^\d+\.\d+\.\d+$/);
  assert.equal(app, api);
});

const file = new URL('./fixtures/chess-match.json', import.meta.url);
test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Chess. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(file, 'utf8')), random = choices(1);
  match.updated = Date.now();
  const { gameView } = bothSee(match);
  assert.deepEqual([gameView.moves.length, gameView.turn, gameView.result], [21, 2, null]);
  for (let i = 0; i < 20 && match.outcome === null; i++) act(match, match.turn, pick(view(match, 'one').gameView.moves, random));
  assert.ok(match.outcome !== null || bothSee(match).gameView.moves.length === 41);
});
