// The rules of Backgammon, shared by the solo game and matches.
// Points are counted from side 0: it moves down from 23 to 0 and side 1 moves up. Side 0's checkers are positive numbers.
const sign = side => side === 0 ? 1 : -1;
export function fresh() {
  const board = Array(24).fill(0);
  board[23] = 2; board[12] = 5; board[7] = 3; board[5] = 5;
  board[0] = -2; board[11] = -5; board[16] = -3; board[18] = -5;
  return { board, bar: [0, 0], off: [0, 0], turn: 0, dice: [], rolled: false, winner: null };
}
/** The same position as the other side sees it. */
export const flip = ({ board, bar, off }) => ({ board: board.map(n => n && -n).reverse(), bar: [...bar].reverse(), off: [...off].reverse() });
export const flipMove = ({ from, to, die }) => ({ from: from === 'bar' ? from : 23 - from, to: to === 'off' ? to : 23 - to, die });

const home = (s, side) => s.bar[side] === 0 && s.board.every((n, i) => n * sign(side) <= 0 || (side === 0 ? i <= 5 : i >= 18));

/** Every move one die allows, before the rules about using as many dice as possible. */
export function single(s) {
  if (!s.rolled || s.winner !== null || !s.dice.length) return [];
  const moves = [], side = s.turn, who = sign(side);
  for (const die of new Set(s.dice)) {
    const froms = s.bar[side] > 0 ? ['bar'] : s.board.flatMap((n, i) => n * who > 0 ? [i] : []);
    for (const from of froms) {
      const to = from === 'bar' ? side === 0 ? 24 - die : die - 1 : from + (side === 0 ? -die : die);
      if (to >= 0 && to < 24) { if (s.board[to] * who >= -1) moves.push({ from, to, die }); continue; }
      if (from === 'bar' || !home(s, side)) continue;
      const distance = side === 0 ? from + 1 : 24 - from;
      if (die < distance) continue;
      if (die > distance && s.board.some((n, i) => n * who > 0 && (side === 0 ? i > from : i < from))) continue;
      moves.push({ from, to: 'off', die });
    }
  }
  return moves;
}

/** Plays a move without checking it. The turn stays open. */
export function apply(s, { from, to, die }) {
  const board = [...s.board], bar = [...s.bar], off = [...s.off], dice = [...s.dice], side = s.turn, who = sign(side);
  if (from === 'bar') bar[side]--; else board[from] -= who;
  if (to === 'off') off[side]++;
  else {
    if (board[to] === -who) { bar[1 - side]++; board[to] = 0; }
    board[to] += who;
  }
  dice.splice(dice.indexOf(die), 1);
  return { ...s, board, bar, off, dice, rolled: true, winner: off[side] === 15 ? side : null };
}

function longest(s, memo) {
  if (s.winner !== null) return 0;
  const moves = single(s);
  if (!moves.length) return 0;
  const key = [s.board, s.bar, s.off, [...s.dice].sort()].join('|'), known = memo.get(key);
  if (known !== undefined) return known;
  const most = Math.max(...moves.map(move => 1 + longest(apply(s, move), memo)));
  memo.set(key, most);
  return most;
}
/** The legal moves now: as many dice as possible must be used, and the higher one if only one can be. */
export function options(s) {
  const moves = single(s);
  if (!moves.length) return [];
  const memo = new Map(), lengths = moves.map(move => 1 + longest(apply(s, move), memo)), most = Math.max(...lengths);
  const best = moves.filter((_, i) => lengths[i] === most);
  if (most > 1 || s.dice.length !== 2 || s.dice[0] === s.dice[1]) return best;
  const high = Math.max(...best.map(({ die }) => die));
  return best.filter(({ die }) => die === high);
}

export const die = random => Math.floor(random() * 6) + 1;
export function rollDice(random) {
  const a = die(random), b = die(random);
  return a === b ? [a, a, a, a] : [a, b];
}
