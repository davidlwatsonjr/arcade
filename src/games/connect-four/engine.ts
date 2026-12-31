export type Player = 0 | 1 | 2;
export type Grid = Player[][];
export type Level = 'easy' | 'medium' | 'hard';
const rows = 6, columns = 7;

/** Every line of four, as cells counted from the top left. */
const lines = Array.from({length: rows * columns}, (_, at) => {
  const r = Math.floor(at / columns), c = at % columns;
  return [[0, 1], [1, 0], [1, 1], [1, -1]].flatMap(([dy, dx]) => {
    const right = c + dx * 3;
    return r + dy * 3 < rows && right >= 0 && right < columns ? [[0, 1, 2, 3].map(k => (r + dy * k) * columns + c + dx * k)] : [];
  });
}).flat();
const linesThrough = Array.from({length: rows * columns}, (_, at) => lines.flatMap((line, i) => line.includes(at) ? [i] : []));

export const initial = (): Grid => Array.from({length: rows}, () => Array<Player>(columns).fill(0));
export const validColumns = (g: Grid) => Array.from({length: columns}, (_, i) => i).filter(i => g[0][i] === 0);
/** The row, from the top, where a disc in this column lands. -1 when the column is full. */
export const landingRow = (g: Grid, column: number) => g.filter(row => !row[column]).length - 1;

export function drop(g: Grid, column: number, player: 1 | 2): Grid | null {
  const landing = landingRow(g, column);
  return landing < 0 ? null : g.map((row, r) => r === landing ? row.map((cell, c) => c === column ? player : cell) : [...row]);
}
/** Every cell in a completed line. One disc can complete several, or a line longer than four. */
export function winningCells(g: Grid) {
  const cells = g.flat();
  return new Set(lines.filter(([a, ...rest]) => cells[a] && rest.every(at => cells[at] === cells[a])).flat());
}
export function winner(g: Grid): Player | 3 {
  const [cell] = winningCells(g);
  return cell !== undefined ? g[Math.floor(cell / columns)][cell % columns] : validColumns(g).length ? 0 : 3;
}

const win = 100_000;
const threat = [[0, 1, 6, 30], [0, 1, 8, 45]];
const middleFirst = [3, 2, 4, 1, 5, 0, 6];

/** Looks `depth` turns past each of the computer's columns. `haste` prefers earlier wins and later losses. */
function search(g: Grid, depth: number, haste: boolean) {
  const heights = Array.from({length: columns}, (_, c) => landingRow(g, c));
  const counts = [new Int8Array(lines.length), new Int8Array(lines.length)];
  let score = 0;
  const worth = (line: number) => {
    const mine = counts[0][line], theirs = counts[1][line];
    return mine && theirs ? 0 : threat[0][mine] - threat[1][theirs];
  };
  /** Adds or removes a disc. True when it completes a line, which stays out of the score. */
  function change(at: number, side: number, by: 1 | -1) {
    let won = false;
    for (const line of linesThrough[at]) {
      const completes = counts[side][line] === (by > 0 ? 3 : 4);
      if (completes) won = true;
      else score -= worth(line);
      counts[side][line] += by;
      if (!completes) score += worth(line);
    }
    return won;
  }
  g.flat().forEach((player, at) => {if (player) change(at, player === 2 ? 0 : 1, 1);});
  let empty = g.flat().filter(player => !player).length;

  /** The value for the computer after `side` drops in this column. */
  function value(column: number, side: number, left: number, alpha: number, beta: number): number {
    const at = heights[column] * columns + column;
    const won = change(at, side, 1);
    heights[column]--;
    empty--;
    let best: number;
    if (won) best = (side ? -1 : 1) * (win + (haste ? left : 0));
    else if (!empty) best = 0;
    else if (!left) best = score;
    else {
      best = side ? -Infinity : Infinity;
      for (const next of middleFirst) {
        if (heights[next] < 0) continue;
        const found = value(next, 1 - side, left - 1, alpha, beta);
        if (side) {best = Math.max(best, found); alpha = Math.max(alpha, best);}
        else {best = Math.min(best, found); beta = Math.min(beta, best);}
        if (alpha >= beta) break;
      }
    }
    empty++;
    heights[column]++;
    change(at, side, -1);
    return best;
  }
  let best = -Infinity, choice = -1;
  for (const column of validColumns(g)) {
    const middle = (3 - Math.abs(column - 3)) * .25;
    // Only a column that can beat the best one so far needs its exact value.
    const found = value(column, 0, depth, best - middle, Infinity) + middle;
    if (found > best) {best = found; choice = column;}
  }
  return choice;
}

const winningColumn = (g: Grid, player: 1 | 2) => validColumns(g).find(column => winner(drop(g, column, player)!) === player);

/** The computer's column, or -1 when the board is full. */
export function aiColumn(g: Grid, level: Level = 'medium', random = Math.random): number {
  const open = validColumns(g);
  if (!open.length) return -1;
  const finish = winningColumn(g, 2);
  if (finish !== undefined) return finish;
  const block = winningColumn(g, 1);
  if (level === 'easy') return block !== undefined && random() < .5 ? block : open[Math.floor(random() * open.length)];
  if (block !== undefined) return block;
  return search(g, level === 'hard' ? 7 : 4, level === 'hard');
}
