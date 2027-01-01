// The Chinese Checkers rules for two players, shared by the solo game and matches. engine.d.mts has the types.
// A hole is named by its cube coordinates, such as "5,-1,-4". Side 0 starts in the bottom triangle, side 1 in the top one.
export const key = (x, y, z) => `${x},${y},${z}`;
const directions = [[1, -1, 0], [1, 0, -1], [0, 1, -1], [-1, 1, 0], [-1, 0, 1], [0, -1, 1]];
const rotate = ([x, y, z]) => [-z, -x, -y];

export const arm = side => {
  const holes = [];
  for (let x = 5; x <= 8; x++) for (let y = -4; y <= 4 - x; y++) {
    let cube = [x, y, -x - y];
    for (let turns = 0; turns < side; turns++) cube = rotate(cube);
    // Adding 0 turns -0 into 0.
    holes.push(key(cube[0] + 0, cube[1] + 0, cube[2] + 0));
  }
  return holes;
};
const homes = [arm(0), arm(3)];
export const goalOf = side => homes[1 - side];

export const spots = (() => {
  const holes = new Map();
  const put = (x, y, z) => holes.set(key(x, y, z), { x, y, z, key: key(x, y, z) });
  for (let x = -4; x <= 4; x++) for (let y = -4; y <= 4; y++) if (Math.abs(x + y) <= 4) put(x, y, 0 - x - y);
  for (let side = 0; side < 6; side++) for (const hole of arm(side)) put(...hole.split(',').map(Number));
  return [...holes.values()].sort((a, b) => a.x - b.x || a.y - b.y);
})();
export const byKey = new Map(spots.map(spot => [spot.key, spot]));

// For each hole, the neighbor in each direction and the hole beyond it.
const around = new Map(spots.map(({ x, y, z, key: hole }) => [hole, directions.map(([a, b, c]) =>
  [key(x + a, y + b, z + c), key(x + 2 * a, y + 2 * b, z + 2 * c)].map(to => byKey.has(to) ? to : undefined))]));

export const fresh = () => ({ pieces: [arm(0), arm(3)], turn: 0, winner: null, moves: 0 });

export function routes(s, from) {
  const found = new Map();
  if (s.winner !== null || !s.pieces[s.turn].includes(from)) return found;
  const taken = new Set(s.pieces.flat());
  for (const [next] of around.get(from)) if (next && !taken.has(next)) found.set(next, [from, next]);
  const seen = new Set([from]), queue = [[from]];
  for (const path of queue) for (const [over, to] of around.get(path.at(-1))) {
    if (!over || !to || !taken.has(over) || taken.has(to) || seen.has(to)) continue;
    seen.add(to);
    const longer = [...path, to];
    if (!found.has(to)) found.set(to, longer);
    queue.push(longer);
  }
  return found;
}
export const isStep = ([from, to]) => around.get(from).some(([next]) => next === to);
export const canMove = s => s.pieces[s.turn].some(from => routes(s, from).size > 0);

export const home = (s, side) => s.pieces[side].filter(piece => goalOf(side).includes(piece)).length;
// A side wins when its goal is full and holds at least one of its own checkers.
const wins = (pieces, side) => {
  const goal = goalOf(side);
  return goal.some(hole => pieces[side].includes(hole)) && goal.every(hole => pieces[0].includes(hole) || pieces[1].includes(hole));
};

export function moveChecker(s, from, to) {
  const path = routes(s, from).get(to);
  if (!path) return s;
  const { turn } = s, rival = 1 - turn, pieces = s.pieces.map(holes => holes.slice());
  pieces[turn][pieces[turn].indexOf(from)] = to;
  // One move can fill both goals. Then the player who moved wins.
  const winner = [turn, rival].find(side => wins(pieces, side)) ?? null;
  return { pieces, turn: rival, winner, moves: s.moves + 1, last: { side: turn, path } };
}
