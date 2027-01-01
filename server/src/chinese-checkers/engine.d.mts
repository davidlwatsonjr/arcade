export type Side = 0 | 1;
export type Spot = { x: number; y: number; z: number; key: string };
export type State = {
  pieces: [string[], string[]];
  turn: Side;
  winner: Side | null;
  moves: number;
  /** The last move, with every hole it touched. */
  last?: { side: Side; path: string[] };
};
export declare const key: (x: number, y: number, z: number) => string;
/** One of the six triangles of the star. Side 0 starts in 0, side 1 in 3. */
export declare const arm: (side: number) => string[];
/** The triangle that a side must fill. */
export declare const goalOf: (side: Side) => string[];
/** Every hole, by row from the top and then from the left. */
export declare const spots: Spot[];
export declare const byKey: Map<string, Spot>;
export declare const fresh: () => State;
/** Where a checker can go, with the holes it passes. A step has two holes, and no checker between them. */
export declare function routes(state: State, from: string): Map<string, string[]>;
export declare const isStep: (path: string[]) => boolean;
/** Whether the player to move has any legal move. */
export declare const canMove: (state: State) => boolean;
/** How many of a side's checkers are in its goal. */
export declare const home: (state: Pick<State, 'pieces'>, side: Side) => number;
/** The same state when the move is not legal. */
export declare function moveChecker(state: State, from: string, to: string): State;
