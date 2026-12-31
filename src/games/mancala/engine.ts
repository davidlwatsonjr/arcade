export type Side = 0 | 1;
/** What a move did. `after` ties it to the board it describes: an older version keeps this field but does not update it. */
type Last = {from: number; seeds: number; captured: number; swept: [number, number] | null; after: number[]};
export type State = {
  /** Your six pits from the left, your store, then the computer's six pits and store, in sowing order. */
  pits: number[];
  turn: Side;
  winner: Side | 2 | null;
  record: [number, number];
  message: string;
  last?: Last;
};

export const stores = [6, 13] as const;
export const start = (record: [number, number] = [0, 0]): State => ({
  pits: [4, 4, 4, 4, 4, 4, 0, 4, 4, 4, 4, 4, 4, 0], turn: 0, winner: null, record, message: 'Your turn — choose a pit on the bottom row.',
});
const sidePits = (side: Side) => side === 0 ? [0, 1, 2, 3, 4, 5] : [7, 8, 9, 10, 11, 12];
export const owner = (pit: number): Side => pit < 7 ? 0 : 1;
const opposite = (pit: number) => 12 - pit;
const sum = (pits: number[]) => pits.reduce((total, seeds) => total + seeds, 0);
export const options = (s: State): number[] => s.winner !== null ? [] : sidePits(s.turn).filter(pit => s.pits[pit] > 0);

/** The pit or store that takes each seed, in order. */
export function path(from: number, seeds: number) {
  const skipped = stores[1 - owner(from)], taken: number[] = [];
  for (let at = from; taken.length < seeds;) {
    at = (at + 1) % 14;
    if (at !== skipped) taken.push(at);
  }
  return taken;
}

export function move(s: State, from: number): State {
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
  const turn = end === store ? me : 1 - me as Side;
  let winner: State['winner'] = null, swept: Last['swept'] = null;
  const left = ([0, 1] as const).map(side => sum(sidePits(side).map(pit => pits[pit]))) as [number, number];
  if (!left[0] || !left[1]) {
    swept = left;
    for (const side of [0, 1] as const) {
      pits[stores[side]] += left[side];
      for (const pit of sidePits(side)) pits[pit] = 0;
    }
    winner = pits[6] === pits[13] ? 2 : pits[6] > pits[13] ? 0 : 1;
  }
  const record: [number, number] = [...s.record];
  if (winner !== null && winner !== 2) record[winner]++;
  // Older versions show this text.
  const message = winner !== null ? winner === 2 ? 'Draw!' : winner === 0 ? 'You win!' : 'Computer wins!'
    : turn === me ? 'Free turn — play again.' : turn === 0 ? 'Your turn.' : 'Computer is thinking…';
  return {pits, turn, winner, record, message, last: {from, seeds, captured, swept, after: pits}};
}

/** The last move, if it led to this board. */
export function lastMove(s: State) {
  const {last} = s;
  if (!last?.after || last.after.some((seeds, pit) => seeds !== s.pits[pit])) return null;
  const end = path(last.from, last.seeds)[last.seeds - 1];
  return {...last, end, emptied: last.captured ? [end, opposite(end)] : []};
}

const count = (seeds: number) => seeds + (seeds === 1 ? ' seed' : ' seeds');
/** Pits count from the left on both sides, so a pit faces the one with the same number. */
const pitNumber = (pit: number) => owner(pit) ? 13 - pit : pit + 1;
export const pitName = (pit: number) => (owner(pit) ? 'Computer pit ' : 'Your pit ') + pitNumber(pit);

/** Such as "You sowed 4 seeds from pit 1 and captured 2 seeds". */
function sowed({from, seeds, captured, end}: NonNullable<ReturnType<typeof lastMove>>) {
  const theirs = owner(from) === 1;
  return `${theirs ? 'Computer' : 'You'} sowed ${count(seeds)} from ${theirs ? 'its ' : ''}pit ${pitNumber(from)}`
    + (end === stores[owner(from)] ? ` and ended in ${theirs ? 'its' : 'your'} store` : captured ? ` and captured ${count(captured)}` : '');
}
/** Says what the last move did and who plays next. */
export function describe(s: State): string {
  const last = lastMove(s), next = s.turn === 0 ? 'Your turn.' : 'Computer’s turn.';
  if (!last) return s.pits.every((seeds, pit) => seeds === start().pits[pit]) ? 'You start. Choose one of your pits in the bottom row.' : next;
  const me = owner(last.from);
  return `${sowed(last)}. ` + (last.end !== stores[me] ? next : me ? 'It plays again.' : 'Play again.');
}

export const result = (s: State) => s.winner === null ? null : s.winner === 2 ? 'Draw' : s.winner ? 'Computer wins' : 'You win!';
/** The last move, the final count, and where the seeds left in the pits went. */
export function resultDetail(s: State) {
  const last = lastMove(s), swept = last?.swept;
  return (last ? `${sowed(last)}. ` : '') + `You have ${s.pits[6]} seeds and the computer has ${s.pits[13]}.`
    + (swept?.[1] ? ` Your pits were empty, so the computer kept its last ${count(swept[1])}.`
      : swept?.[0] ? ` The computer’s pits were empty, so you kept your last ${count(swept[0])}.` : '');
}

export function computer(s: State, random = Math.random): State {
  if (s.turn !== 1 || s.winner !== null) return s;
  const scored = options(s).map(pit => {
    const next = move(s, pit);
    return {next, value: (next.pits[13] - s.pits[13]) * 3 + (next.turn === 1 ? 5 : 0) - (next.pits[6] - s.pits[6]) * 2 + random() * .15};
  });
  return scored.sort((a, b) => b.value - a.value)[0].next;
}
