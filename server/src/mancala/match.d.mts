/** A player's own pits are 0 to 5, from their left. */
export type Action = { kind: 'sow'; pit: number };
/** Pits run in sowing order: seat 1's six pits and store, then seat 2's. `swept` has what was left on each side at the end, and `before` the pits sown earlier in the same turn. */
export type View = { pits: number[]; turn: 1 | 2; last: { from: number; seeds: number; captured: number; swept: [number, number] | null; before: number[] } | null; result: 1 | 2 | 'draw' | null };
