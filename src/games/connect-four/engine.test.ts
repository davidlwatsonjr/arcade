import {describe, expect, it} from 'vitest';
import {aiColumn, drop, initial, landingRow, validColumns, winner, winningCells, type Grid, type Level} from './engine';

/** Rows from the top. X is the player, O the computer. */
const grid = (...rows: string[]): Grid => [...Array(6 - rows.length).fill('.......'), ...rows]
  .map(row => [...row].map(cell => cell === 'X' ? 1 : cell === 'O' ? 2 : 0));
const cells = (g: Grid) => [...winningCells(g)].sort((a, b) => a - b);
const seeded = (seed: number) => () => {
  seed = seed + 0x6D2B79F5 | 0;
  let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
  t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
  return ((t ^ t >>> 14) >>> 0) / 4294967296;
};
const swapped = (g: Grid) => g.map(row => row.map(cell => cell ? 3 - cell : 0)) as Grid;
const full = ['XXOOXXO', 'OOXXOOX', 'XXOOXXO', 'OOXXOOX', 'XXOOXXO', 'OOXXOOX'];

describe('Connect Four rules', () => {
  it('drops to the lowest free cell and refuses a full column', () => {
    let g = initial();
    for (let i = 0; i < 6; i++) {
      expect(landingRow(g, 0)).toBe(5 - i);
      g = drop(g, 0, i % 2 ? 1 : 2)!;
      expect(g[5 - i][0]).toBe(i % 2 ? 1 : 2);
    }
    expect(landingRow(g, 0)).toBe(-1);
    expect(drop(g, 0, 1)).toBeNull();
    expect(validColumns(g)).toEqual([1, 2, 3, 4, 5, 6]);
  });
  it.each([
    ['across, bottom left', [35, 36, 37, 38]], ['across, bottom right', [38, 39, 40, 41]],
    ['across, top left', [0, 1, 2, 3]], ['across, top right', [3, 4, 5, 6]],
    ['down, left edge', [14, 21, 28, 35]], ['down, right edge', [20, 27, 34, 41]],
    ['down, from the top', [0, 7, 14, 21]], ['down, from the top right', [6, 13, 20, 27]],
    ['falling, top left', [0, 8, 16, 24]], ['falling, bottom right', [17, 25, 33, 41]],
    ['rising, top right', [6, 12, 18, 24]], ['rising, bottom left', [17, 23, 29, 35]],
  ])('finds four %s', (_, line) => {
    for (const player of [1, 2] as const) {
      const flat = Array(42).fill(0);
      for (const at of line) flat[at] = player;
      const g = Array.from({length: 6}, (_, r) => flat.slice(r * 7, r * 7 + 7)) as Grid;
      expect(winner(g)).toBe(player);
      expect(cells(g)).toEqual(line);
    }
  });
  it('does not join a line across the edge', () => {
    expect(winner(grid('.....XX', 'XX.....'))).toBe(0);
    expect(winner(grid('...XXX.', 'X......'))).toBe(0);
  });
  it('marks more than four winning cells', () => {
    expect(cells(grid('XXXXXXX'))).toEqual([35, 36, 37, 38, 39, 40, 41]);
    expect(cells(grid('X......', 'X......', 'X......', 'XXXX...'))).toEqual([14, 21, 28, 35, 36, 37, 38]);
  });
  it('calls a full board a draw, and a win on the last cell a win', () => {
    const g = grid(...full);
    expect(winner(g)).toBe(3);
    const last = grid('XXO.XXO', ...full.slice(1).map((row, r) => r < 3 ? row.slice(0, 3) + 'X' + row.slice(4) : row));
    expect(validColumns(last)).toEqual([3]);
    expect(winner(last)).toBe(0);
    expect(winner(drop(last, 3, 1)!)).toBe(1);
    expect(winner(drop(last, 3, 2)!)).toBe(3);
  });
});

describe('Connect Four computer', () => {
  it.each(['easy', 'medium', 'hard'] as Level[])('%s takes a win', level => {
    expect(aiColumn(grid('XX.....', 'XOOO..X'), level, seeded(1))).toBe(4);
  });
  it.each(['medium', 'hard'] as Level[])('%s blocks a win', level => {
    expect(aiColumn(grid('O......', 'XXX.O..'), level)).toBe(3);
  });
  it('makes no move on a full board', () => expect(aiColumn(grid(...full))).toBe(-1));
  // Answers recorded from the search in v1.9.0, which Medium must keep.
  it.each([
    ['O.....O/XXO..XX', 4],
    ['...X.../...O..O/O..X..X/X.OOX.X', 0],
    ['....O.X/OO.XX.X', 5],
    ['......X', 3],
    ['......X', 3],
    ['O..O.../X..X.../X..O..X/OO.OX.O/XOOXX.X/OXOXOXX', 2],
    ['.X...../.XO.XXO/.OXXOOO/OXXOXXO', 6],
    ['O..X.../X.OX...', 3],
    ['.X.XO..', 3],
    ['O..X..X/OX.X..O/XOXOO.X', 0],
    ['..O..../..X..../XXO..../OOX..../OXXOX..', 3],
    ['.O.XX..', 5],
    ['.....X./O..XXO./X..OOXO/XXOOOXX', 3],
    ['...X...', 3],
    ['..XO.../..OO.../O.XX.../OXOOX../OXXXOO./XXOXOXX', 0],
    ['X....../O....../X.O.XO./XOXXOO./OXXXOXO', 5],
    ['X....../OO...../XX..O../OX..OX./OO..XXX', 3],
    ['X..X..X/O..O.XO', 5],
    ['...O.X./O.OX.XX', 4],
    ['...OX.X/...OX.X/..OOO.O/..OXXOX/O.XOXXX', 3],
    ['X....../O....../O.X..../X.X..../XXO..../XOX.OOO', 3],
    ['....X../....X../....X../.X..O.X/OO.OXOX/XXOOOXO', 2],
    ['..X.XO.', 4],
    ['......X', 3],
  ])('Medium keeps its answer in position %#', (g, column) => {
    expect(aiColumn(grid(...g.split('/')))).toBe(column);
  });
  it.each([['medium', 'easy'], ['hard', 'medium']] as const)('%s scores at least 60%% of 200 games against %s', (level, other) => {
    let points = 0;
    for (let game = 0; game < 200; game++) {
      // Each opening of four random discs is played twice, once from each side.
      const random = seeded(1000 + (game >> 1)), first = game % 2 === 0;
      let g = initial();
      for (let turn = 0; !winner(g); turn++) {
        const player = turn % 2 ? 2 : 1, open = validColumns(g);
        const column = turn < 4 ? open[Math.floor(random() * open.length)]
          : aiColumn(player === 2 ? g : swapped(g), (player === 1) === first ? level : other, random);
        g = drop(g, column, player)!;
      }
      const end = winner(g);
      points += end === 3 ? .5 : end === (first ? 1 : 2) ? 1 : 0;
    }
    expect(points / 200).toBeGreaterThanOrEqual(.6);
  }, 180_000);
});
