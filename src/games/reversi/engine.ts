export type Side = 1 | -1;
export type Level = 'easy' | 'medium' | 'hard';
/** What the last move did. `passed` is the side whose turn was skipped just before the current one. */
type Move = {at: number; flipped: number[]; passed?: Side; discs: number};
/** The player is 1 and moves first. */
export type State = {
  board: number[];
  turn: Side;
  winner: Side | 0 | null;
  record: [number, number];
  /** Shown by older versions, which can open the same save. */
  message: string;
  /** Missing in older saves. Read it with `lastMove`. */
  move?: Move;
};

const directions = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
export const cellName = (at: number) => `row ${Math.floor(at / 8) + 1}, column ${at % 8 + 1}`;
/** Discs of the player, then of the computer. */
export const counts = (board: readonly number[]) => [1, -1].map(side => board.filter(disc => disc === side).length);

export function start(record: [number, number] = [0, 0]): State {
  const board = Array(64).fill(0);
  board[27] = board[36] = -1;
  board[28] = board[35] = 1;
  return {board, turn: 1, winner: null, record, message: 'Your move.'};
}
export function flips(board: readonly number[], at: number, side: Side): number[] {
  if (board[at] !== 0) return [];
  return directions.flatMap(([dy, dx]) => {
    const line: number[] = [];
    for (let y = Math.floor(at / 8) + dy, x = at % 8 + dx; y >= 0 && y < 8 && x >= 0 && x < 8; y += dy, x += dx) {
      const disc = board[y * 8 + x];
      if (disc === side) return line;
      if (!disc) break;
      line.push(y * 8 + x);
    }
    return [];
  });
}
export const legal = (board: readonly number[], side: Side) => board.flatMap((_, at) => flips(board, at, side).length ? [at] : []);

/** The last move. An older version keeps a stale one when it plays on, but every move adds a disc, so the count gives it away. */
export const lastMove = ({move, board}: State) => move?.discs === board.filter(Boolean).length ? move : undefined;

/** What just happened and who moves now. A pass names the cell, so a second pass in a row is announced too. */
export function describe(s: State): string {
  const {board, turn, winner} = s, move = lastMove(s);
  if (winner !== null) {
    const [mine, theirs] = counts(board);
    return winner === 0 ? `Draw, ${mine} to ${theirs}.` : winner === 1 ? `You win, ${mine} to ${theirs}.` : `Computer wins, ${theirs} to ${mine}.`;
  }
  if (turn === -1) return move?.passed === 1 ? `Computer played ${cellName(move.at)}. You have no legal move and pass.` : 'Computer is thinking…';
  if (move?.passed === -1) return `You played ${cellName(move.at)}. Computer has no legal move and passes. Your move.`;
  if (!move) return 'Your move.';
  return `${move.passed === 1 ? 'You had no legal move. ' : ''}Computer played ${cellName(move.at)}. Your move.`;
}
export function play(s: State, at: number): State {
  const side = s.turn, other = -side as Side;
  const flipped = s.winner === null ? flips(s.board, at, side) : [];
  if (!flipped.length) return s;
  const board = s.board.slice();
  for (const cell of [at, ...flipped]) board[cell] = side;
  const move: Move = {at, flipped, discs: board.filter(Boolean).length};
  const next: State = {...s, board, move};
  if (legal(board, other).length) {
    next.turn = other;
    // The skipped player still sees why, now that the turn is back.
    if (lastMove(s)?.passed === other) move.passed = other;
  } else if (legal(board, side).length) move.passed = other;
  else {
    const [mine, theirs] = counts(board);
    next.winner = Math.sign(mine - theirs) as Side | 0;
    next.record = [s.record[0] + Number(mine > theirs), s.record[1] + Number(theirs > mine)];
  }
  return {...next, message: describe(next)};
}

const corner = (at: number) => [0, 7, 56, 63].includes(at);
/** Medium: flips, edges and corners, less the replies it leaves. Looks one turn ahead. */
function worth(before: readonly number[], at: number) {
  const board = before.slice(), taken = flips(board, at, -1), row = Math.floor(at / 8), column = at % 8;
  for (const cell of [at, ...taken]) board[cell] = -1;
  return taken.length + (row % 7 ? 0 : 4) + (column % 7 ? 0 : 4) + (corner(at) ? 80 : 0) - legal(board, 1).length * .65;
}

const weights = [
  120, -25, 15, 6, 6, 15, -25, 120,
  -25, -45, -4, -4, -4, -4, -45, -25,
  15, -4, 5, 3, 3, 5, -4, 15,
  6, -4, 3, 2, 2, 3, -4, 6,
];
const weight = (at: number) => weights[at < 32 ? at : 63 - at];
const byWeight = Array.from({length: 64}, (_, at) => at).sort((a, b) => weight(b) - weight(a));

/** Hard: looks several turns ahead, and plays the last empty cells exactly. */
function search(start: readonly number[]) {
  const board = start.slice();
  const empty = board.filter(disc => !disc).length;
  function value(side: Side, left: number, alpha: number, beta: number, passed: boolean): number {
    const moves = byWeight.flatMap(at => {
      const taken = flips(board, at, side);
      return taken.length ? [[at, taken] as const] : [];
    });
    if (!moves.length) {
      if (!passed) return -value(-side as Side, left, -beta, -alpha, true);
      return board.reduce((sum, disc) => sum + disc, 0) * side * 1000;
    }
    if (left <= 0) return board.reduce((sum, disc, at) => sum + disc * weight(at), 0) * side + 8 * (moves.length - legal(board, -side as Side).length);
    let best = -Infinity;
    for (const move of moves) {
      best = Math.max(best, after(move, side, left, alpha, beta));
      alpha = Math.max(alpha, best);
      if (alpha >= beta) break;
    }
    return best;
  }
  function after([at, taken]: readonly [number, number[]], side: Side, left: number, alpha: number, beta: number) {
    board[at] = side;
    for (const cell of taken) board[cell] = side;
    const found = -value(-side as Side, left - 1, -beta, -alpha, false);
    board[at] = 0;
    for (const cell of taken) board[cell] = -side;
    return found;
  }
  const depth = empty <= 8 ? empty : 4;
  let best = -Infinity, choice = -1;
  for (const at of byWeight) {
    const taken = flips(board, at, -1);
    if (!taken.length) continue;
    const found = after([at, taken], -1, depth, best, Infinity);
    if (found > best) {best = found; choice = at;}
  }
  return choice;
}

/** The computer's cell. It needs at least one legal move. */
export function choose(board: readonly number[], level: Level = 'medium', random = Math.random): number {
  const moves = legal(board, -1);
  if (level === 'hard') return search(board);
  if (level === 'easy') {
    // Any legal move, and half the time it overlooks a corner.
    const others = moves.filter(at => !corner(at)), seen = others.length && random() < .5 ? others : moves;
    return seen[Math.floor(random() * seen.length)];
  }
  const scored = moves.map(at => [at, worth(board, at) + random() * .15]);
  return scored.reduce((best, move) => move[1] > best[1] ? move : best)[0];
}
