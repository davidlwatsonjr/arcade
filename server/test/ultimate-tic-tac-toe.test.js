import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { change, newMatch, rematchId, view } from '../src/pilot/matches.mjs';
import { setup } from './fixtures/match-api.mjs';

const mathRandom = Math.random;
before(() => { Math.random = () => { throw new Error('Math.random in a match'); }; });
after(() => { Math.random = mathRandom; });

const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
// Boards are written for the player to move: m is that player's mark, t the other's.
const wonM = 'mmm.t.t..', wonT = 'ttt.m.m..', drawn = 'mtmmtttmm';
const result = text => text === wonM ? 'm' : text === wonT ? 't' : text === drawn ? 'draw' : null;
const seats = [{ seat: 1, m: 'X', t: 'O' }, { seat: 2, m: 'O', t: 'X' }];

function matchAt({ seat, m, t }, boards, target) {
  const mark = { m, t }, texts = Array.from({ length: 9 }, (_, board) => boards[board] ?? '.........');
  const cells = texts.flatMap(text => [...text].map(value => mark[value] ?? null));
  const match = newMatch('ultimate-tic-tac-toe', 'one', 'One', 'invite');
  change(match, 'two', { type: 'join', name: 'Two', invite: 'invite' });
  match.gameState = JSON.stringify({ cells, boards: texts.map(text => mark[result(text)] ?? result(text)), target, turn: m, winner: null,
    moves: cells.filter(Boolean).length });
  match.turn = seat;
  return match;
}
const act = (match, seat, board, cell) => change(match, ['one', 'two'][seat - 1],
  { type: 'move', revision: match.revision, actionId: randomUUID(), target: { kind: 'mark', board, cell } });
function refused(match, seat, board, cell) {
  const stored = structuredClone(match);
  assert.throws(() => act(match, seat, board, cell), error => error.status === 409, `${board}/${cell}`);
  assert.deepEqual(match, stored);
}
const bothSee = match => {
  const [one, two] = ['one', 'two'].map(uid => view(match, uid));
  for (const field of ['gameView', 'outcome', 'finishReason', 'turn']) assert.deepEqual(one[field], two[field]);
  return one;
};

for (const player of seats) {
  const { seat, m } = player, at = (boards, target) => matchAt(player, boards, target);

  test(`seat ${seat}: must play in the board the last move named`, () => {
    const match = at({ 4: 't........' }, 4);
    for (const board of [0, 1, 2, 3, 5, 6, 7, 8]) refused(match, seat, board, 8);
    refused(match, seat, 4, 0); // taken
    refused(match, 3 - seat, 4, 8); // not their turn
    act(match, seat, 4, 8);
    const { gameView, turn } = bothSee(match);
    assert.deepEqual([gameView.target, gameView.last, gameView.turn, turn, gameView.cells[44]], [8, 44, 3 - seat, 3 - seat, m]);
    // The other player is now held to the bottom-right board.
    refused(match, 3 - seat, 4, 1);
    act(match, 3 - seat, 8, 0);
  });

  for (const [name, closed] of [['won', wonM], ['lost', wonT], ['drawn', drawn]]) test(`seat ${seat}: a ${name} target board gives the other player any open board`, () => {
    for (const board of [1, 2, 3, 5, 6, 7, 8]) {
      const match = at({ 0: closed }, 4);
      act(match, seat, 4, 0);
      assert.equal(bothSee(match).gameView.target, null);
      refused(match, 3 - seat, 0, 3);
      refused(match, 3 - seat, 4, 0);
      act(match, 3 - seat, board, 4);
      assert.equal(bothSee(match).gameView.target, 4);
    }
  });

  test(`seat ${seat}: finishing the board a move points to also gives a free choice`, () => {
    const match = at({ 2: 'mm.......' }, 2);
    act(match, seat, 2, 2);
    const { gameView } = bothSee(match);
    assert.deepEqual([gameView.boards[2], gameView.target], [m, null]);
  });

  test(`seat ${seat}: each of the eight lines of boards wins`, () => {
    for (const [a, b, c] of lines) for (const [last, ...others] of [[a, b, c], [b, c, a], [c, a, b]]) {
      const match = at({ [others[0]]: wonM, [others[1]]: wonM, [last]: 'mm.......' }, last);
      act(match, seat, last, 2);
      const seen = bothSee(match);
      assert.deepEqual([seen.outcome, seen.finishReason, seen.gameView.result], [seat, 'played', seat]);
      assert.equal(match.events.at(-1).type, 'finished');
    }
  });

  test(`seat ${seat}: a line with a drawn or lost board does not win`, () => {
    for (const other of [drawn, wonT]) {
      const match = at({ 0: wonM, 1: other, 2: 'mm.......' }, 2);
      act(match, seat, 2, 2);
      assert.equal(match.outcome, null);
    }
  });

  test(`seat ${seat}: no line once every board is closed is a draw, and not before`, () => {
    // m t m / m t t / t m and a last board that is drawn.
    const boards = { 0: wonM, 1: wonT, 2: wonM, 3: wonM, 4: wonT, 5: wonT, 6: wonT, 7: wonM };
    const early = at({ ...boards, 7: '.........', 8: 'mtmmtttm.' }, 8);
    act(early, seat, 8, 8);
    assert.equal(early.outcome, null);
    const match = at({ ...boards, 8: 'mtmmtttm.' }, 8);
    act(match, seat, 8, 8);
    const seen = bothSee(match);
    assert.deepEqual([seen.gameView.boards[8], seen.outcome, seen.finishReason, seen.gameView.result], ['draw', 'draw', 'played', 'draw']);
  });
}

// Repeatable choices, without Math.random.
function choices(seed) {
  return () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
}
// The legal moves, worked out here only from what a player sees.
function legal({ cells, boards, target, last }) {
  if (last !== undefined) assert.equal(target, boards[last % 9] ? null : last % 9);
  return cells.flatMap((mark, index) => {
    const board = Math.floor(index / 9);
    return mark || boards[board] || (target !== null && board !== target) ? [] : [[board, index % 9]];
  });
}

test('guests play whole matches through the API, and a rematch swaps seats', async t => {
  const api = await setup(t);
  for (let seed = 1; seed <= 4; seed++) {
    const { id } = await api.start('ultimate-tic-tac-toe'), random = choices(seed);
    let match = api.stored(id);
    while (match.outcome === null) {
      const [letter, other] = match.turn === 1 ? ['a', 'b'] : ['b', 'a'];
      const [mine, theirs] = await Promise.all([letter, other].map(who => api.ok(who, '/matches/' + id)));
      assert.deepEqual(mine.gameView, theirs.gameView);
      assert.deepEqual([mine.canAct, theirs.canAct], [true, false]);
      const moves = legal(mine.gameView), [board, cell] = moves[Math.floor(random() * moves.length)], target = { kind: 'mark', board, cell };
      assert.equal((await api.act(other, id, target)).status, 409);
      const actionId = randomUUID(), { revision } = match;
      assert.equal((await api.act(letter, id, target, { actionId })).status, 200);
      match = api.stored(id);
      // Sending the same action again changes nothing.
      assert.equal((await api.act(letter, id, target, { actionId, revision })).status, 200);
      assert.deepEqual(api.stored(id), match);
    }
    assert.equal(match.finishReason, 'played');
    assert.equal((await api.ok('a', '/matches')).find(item => item.id === id).gameView, undefined);
    const rematch = await api.ok('a', '/matches/' + id, { type: 'rematch' });
    assert.deepEqual([rematch.id, rematch.seat, rematch.canAct, rematch.gameView.moves], [rematchId(id), 2, false, 0]);
  }
});

test('malformed moves are refused without a change or a server error', async t => {
  const api = await setup(t), { id } = await api.start('ultimate-tic-tac-toe'), stored = api.stored(id);
  const good = { kind: 'mark', board: 0, cell: 0 };
  for (const target of [null, 0, [], {}, [0, 0], { board: 0, cell: 0 }, { kind: 'mark' }, { kind: 'mark', board: 0 }, { ...good, kind: 'move' }, { ...good, turn: 'O' },
    { ...good, board: 9 }, { ...good, board: -1 }, { ...good, cell: 9 }, { ...good, cell: 1.5 }, { ...good, cell: '1' }, { ...good, board: null }, { ...good, board: [0] }])
    assert.equal((await api.act('a', id, target)).status, 400, JSON.stringify(target));
  assert.equal((await api.act('a', id, good, { revision: 0 })).status, 409);
  assert.equal((await api.act('c', id, good)).status, 404);
  assert.deepEqual(api.stored(id), stored);
});

test('resigning shows the winner without a result from the rules', async t => {
  const api = await setup(t), { id } = await api.start('ultimate-tic-tac-toe');
  await api.ok('a', '/matches/' + id, { type: 'resign', revision: 1, actionId: randomUUID() });
  const match = await api.ok('b', '/matches/' + id);
  assert.deepEqual([match.outcome, match.finishReason, match.gameView.result, match.canAct], [2, 'resigned', null, false]);
});

const file = new URL('./fixtures/ultimate-tic-tac-toe-match.json', import.meta.url);
test('a match stored by the first version loads and plays on', () => {
  // Recorded from the version that added Ultimate Tic-Tac-Toe. Do not record it again; add later versions beside it.
  const match = JSON.parse(readFileSync(file, 'utf8')), random = choices(1);
  match.updated = Date.now();
  const { gameView } = bothSee(match);
  assert.deepEqual([gameView.moves, gameView.turn, gameView.result], [21, 2, null]);
  while (match.outcome === null) { const moves = legal(view(match, 'one').gameView); act(match, match.turn, ...moves[Math.floor(random() * moves.length)]); }
  assert.equal(match.finishReason, 'played');
});
