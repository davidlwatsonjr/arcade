export type Side = 0 | 1;
/** What a move did. `after` ties it to the board it describes: an older version keeps this field but does not update it. */
export type Last = { from: number; seeds: number; captured: number; swept: [number, number] | null; after: number[] };
export type State = {
  /** Side 0's six pits from its left, its store, then side 1's six pits and store, in sowing order. */
  pits: number[];
  turn: Side;
  /** 2 is a draw. */
  winner: Side | 2 | null;
  last?: Last;
};
export declare const stores: readonly [6, 13];
export declare const fresh: () => State;
export declare const owner: (pit: number) => Side;
export declare const options: (state: State) => number[];
/** The pit or store that takes each seed, in order. */
export declare function path(from: number, seeds: number): number[];
/** The same state when the move is not legal. */
export declare function sow(state: State, from: number): State;
/** The last move, if it led to this board. */
export declare function lastMove(state: Pick<State, 'pits' | 'last'>): (Last & { end: number; emptied: number[] }) | null;
