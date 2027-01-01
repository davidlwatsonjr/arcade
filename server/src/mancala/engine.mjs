// The rules of Mancala (Kalah, six pits and four seeds), shared by the solo game and matches.
// Pits run in sowing order: side 0's six pits from its left, its store, then side 1's six pits and store.
export const stores = [6, 13];
export const fresh = () => ({ pits: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], turn: 0, winner: null });
const sidePits = side => side === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12];
export const owner = pit => pit < 7 ? 0 : 1;
const opposite = pit => 12 - pit;
const sum = pits => pits.reduce((total, seeds) => total + seeds, 0);
export const options = s => s.winner !== null ? [] : sidePits(s.turn).filter(pit => s.pits[pit] > 0);

export function path(from, seeds) {
  const skipped = stores[1 - owner(from)], taken = [];
  for (let at = from; taken.length < seeds;) {
    at = (at + 1) % 14;
    if (at !== skipped) taken.push(at);
  }
  return taken;
}

export function sow(s, from) {
  if (!options(s).includes(from)) return s;
  const me = s.turn, store = stores[me], pits = [...s.pits], seeds = pits[from], way = path(from, seeds), end = way[seeds - 1];
  pits[from] = 0;
  for (const at of way) pits[at]++;
  let captured = 0;
  if (pits[end] === 1 && end !== store && owner(end) === me && pits[opposite(end)]) {
    captured = pits[opposite(end)];
    pits[store] += captured + 1;
    pits[end] = pits[opposite(end)] = 0;
  }
  const turn = end === store ? me : 1 - me;
  let winner = null, swept = null;
  const left = [0, 1].map(side => sum(sidePits(side).map(pit => pits[pit])));
  if (!left[0] || !left[1]) {
    swept = left;
    for (const side of [0, 1]) {
      pits[stores[side]] += left[side];
      for (const pit of sidePits(side)) pits[pit] = 0;
    }
    winner = pits[6] === pits[13] ? 2 : pits[6] > pits[13] ? 0 : 1;
  }
  return { pits, turn, winner, last: { from, seeds, captured, swept, after: pits } };
}

export function lastMove(s) {
  const { last } = s;
  if (!last?.after || last.after.some((seeds, pit) => seeds !== s.pits[pit])) return null;
  const end = path(last.from, last.seeds)[last.seeds - 1];
  return { ...last, end, emptied: last.captured ? [end, opposite(end)] : [] };
}
