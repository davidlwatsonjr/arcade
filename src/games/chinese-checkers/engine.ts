export type Side = 0 | 1;
export type Spot = {x: number; y: number; z: number; key: string};
export type State = {
  pieces: [string[], string[]]; turn: Side; winner: Side | null; moves: number; record: [number, number];
  /** The last move, with every hole it touched. */
  last?: {side: Side; path: string[]};
};
type Cube = [number, number, number];

export const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
const directions: Cube[] = [[1, -1, 0], [1, 0, -1], [0, 1, -1], [-1, 1, 0], [-1, 0, 1], [0, -1, 1]];
const rotate = ([x, y, z]: Cube): Cube => [-z, -x, -y];

/** One of the six triangles of the star. You start in 0, the computer in 3. */
export const arm = (side: number): string[] => {
  const holes: string[] = [];
  for (let x = 5; x <= 8; x++) for (let y = -4; y <= 4 - x; y++) {
    let cube: Cube = [x, y, -x - y];
    for (let turns = 0; turns < side; turns++) cube = rotate(cube);
    // Adding 0 turns -0 into 0.
    holes.push(key(cube[0] + 0, cube[1] + 0, cube[2] + 0));
  }
  return holes;
};
const homes = [arm(0), arm(3)];
/** The triangle that a side must fill. */
export const goalOf = (side: Side) => homes[1 - side];
const tips = homes.map(holes => holes.find(hole => /^-?8,/.test(hole))!);

/** Every hole, by row from the top and then from the left. */
export const spots: Spot[] = (() => {
  const holes = new Map<string, Spot>();
  const put = (x: number, y: number, z: number) => holes.set(key(x, y, z), {x, y, z, key: key(x, y, z)});
  for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) if (Math.abs(x + y) <= 4) put(x, y, 0 - x - y);
  for (let side = 0; side < 6; side++) for (const hole of arm(side)) put(...hole.split(',').map(Number) as Cube);
  return [...holes.values()].sort((a, b) => a.x - b.x || a.y - b.y);
})();
export const byKey = new Map(spots.map(spot => [spot.key, spot]));
const names = new Map(spots.map(spot => [spot.key, `row ${spot.x + 9}, hole ${spots.filter(other => other.x === spot.x && other.y <= spot.y).length}`]));
export const place = (hole: string) => names.get(hole)!;

/** For each hole, the neighbor in each direction and the hole beyond it. */
const around = new Map(spots.map(({x, y, z, key: hole}) => [hole, directions.map(([a, b, c]) =>
  [key(x + a, y + b, z + c), key(x + 2 * a, y + 2 * b, z + 2 * c)].map(to => byKey.has(to) ? to : undefined))]));

export const start = (): State => ({pieces: [arm(0), arm(3)], turn: 0, winner: null, moves: 0, record: [0, 0]});

/** Where a checker can go, with the holes it passes. A step has two holes, and no checker between them. */
export function routes(s: State, from: string): Map<string, string[]> {
  const found = new Map<string, string[]>();
  if (s.winner !== null || !s.pieces[s.turn].includes(from)) return found;
  const taken = new Set(s.pieces.flat());
  for (const [next] of around.get(from)!) if (next && !taken.has(next)) found.set(next, [from, next]);
  const seen = new Set([from]), queue = [[from]];
  for (const path of queue) for (const [over, to] of around.get(path.at(-1)!)!) {
    if (!over || !to || !taken.has(over) || taken.has(to) || seen.has(to)) continue;
    seen.add(to);
    const longer = [...path, to];
    if (!found.has(to)) found.set(to, longer);
    queue.push(longer);
  }
  return found;
}
export const destinations = (s: State, from: string) => [...routes(s, from).keys()];
export const isStep = ([from, to]: string[]) => around.get(from)!.some(([next]) => next === to);

/** How many of a side's checkers are in its goal. */
export const home = (s: State, side: Side) => s.pieces[side].filter(piece => goalOf(side).includes(piece)).length;
/** A side wins when its goal is full and holds at least one of its own checkers. */
const wins = (pieces: State['pieces'], side: Side) => {
  const goal = goalOf(side);
  return goal.some(hole => pieces[side].includes(hole)) && goal.every(hole => pieces[0].includes(hole) || pieces[1].includes(hole));
};

export function move(s: State, from: string, to: string): State {
  const path = routes(s, from).get(to);
  if (!path) return s;
  const {turn} = s, rival = (1 - turn) as Side, pieces: State['pieces'] = [s.pieces[0].slice(), s.pieces[1].slice()];
  pieces[turn][pieces[turn].indexOf(from)] = to;
  const winner = [turn, rival].find(side => wins(pieces, side)) ?? null, record: State['record'] = [...s.record];
  if (winner !== null) record[winner]++;
  return {...s, pieces, turn: rival, winner, moves: s.moves + 1, record, last: {side: turn, path}};
}

const distance = (a: string, b: string) => {
  const from = byKey.get(a)!, to = byKey.get(b)!;
  return Math.max(Math.abs(from.x - to.x), Math.abs(from.y - to.y), Math.abs(from.z - to.z));
};
/** What a checker still has to travel, for each side. The square pulls the last ones along. */
const travel = ([0, 1] as const).map(side => new Map(spots.map(({key: hole}) => {
  const steps = distance(hole, tips[1 - side]);
  return [hole, steps + steps * steps * .06];
})));

/** The move that brings a side closest to its goal, counting the best move after it. */
export function bestMove(s: State, random = Math.random): [string, string] | null {
  const side = s.turn, cost = travel[side], ranked: {from: string; to: string; score: number}[] = [];
  for (const from of s.pieces[side]) for (const to of destinations(s, from)) {
    const next = move(s, from, to);
    if (next.winner === side) return [from, to];
    let follow = -Infinity;
    const again: State = {...next, winner: null, turn: side};
    for (const piece of again.pieces[side]) for (const hole of destinations(again, piece)) follow = Math.max(follow, cost.get(piece)! - cost.get(hole)!);
    // The first move counts a little more, so progress is not put off.
    ranked.push({from, to, score: (cost.get(from)! - cost.get(to)!) * 1.1 + follow + random() * .3});
  }
  ranked.sort((a, b) => b.score - a.score);
  // Do not open the way to an immediate loss, if there is another move.
  const safe = ranked.find(({from, to}) => {
    const next = move(s, from, to);
    return next.winner === null && !next.pieces[next.turn].some(piece => destinations(next, piece).some(hole => goalOf(next.turn).includes(hole) && move(next, piece, hole).winner !== null));
  }) ?? ranked[0];
  return safe ? [safe.from, safe.to] : null;
}
export function computerMove(s: State): State {
  const best = s.turn === 1 && s.winner === null && bestMove(s);
  return best ? move(s, ...best) : s;
}

/** Why the game ended. */
export function reason(s: State): string {
  const own = home(s, s.winner!), rest = 10 - own;
  return s.winner ? `Its goal is full with ${own} of its checkers${rest ? ` and ${rest} of yours` : ''}.`
    : `Your goal is full with ${own} of your checkers${rest ? ` and ${rest} of the computer’s` : ''}.`;
}
/** What just happened and what to do next. `tapped` is a hole that could not be used. */
export function statusText(s: State, {selected, tapped}: {selected?: string; tapped?: string} = {}): string {
  if (s.winner !== null) return (s.winner ? 'The computer wins. ' : 'You win! ') + reason(s);
  if (tapped && !s.turn) return selected ? `Your checker cannot reach ${place(tapped)}. Choose a marked hole.`
    : s.pieces[0].includes(tapped) ? 'That checker cannot move yet. Select another.' : 'Select one of your checkers first.';
  if (selected) return 'Choose a marked hole: a dot is a step, a diamond is a jump.';
  const said = s.last && `${s.last.side ? 'The computer' : 'You'} ${isStep(s.last.path) ? 'stepped' : s.last.path.length === 2 ? 'jumped' : `jumped ${s.last.path.length - 1} times,`} from ${place(s.last.path[0])} to ${place(s.last.path.at(-1)!)}. `;
  return (said ?? '') + (s.turn ? 'The computer’s turn.' : 'Select one of your checkers.');
}
