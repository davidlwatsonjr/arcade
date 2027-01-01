export type Mark = 'X' | 'O' | null;
export type Result = 'X' | 'O' | 'draw' | null;
export type State = {
  cells: Mark[];
  boards: Result[];
  /** The board the next move must use. Null when any open board may be used. */
  target: number | null;
  turn: 'X' | 'O';
  winner: Result;
  moves: number;
  /** The last cell played. A game saved by an older version has none. */
  last?: number;
};
export declare const fresh: () => State;
/** The eight lines of three, for cells in a board and for boards in the game. */
export declare const lines: readonly (readonly [number, number, number])[];
/** The result of one board from its nine cells. */
export declare const outcome: (cells: readonly Mark[]) => Result;
/** The result of the game from its nine boards. */
export declare const overall: (boards: readonly Result[]) => Result;
/** The three boards that won the game. One move can finish two lines. */
export declare const winningLines: (boards: readonly Result[]) => (readonly [number, number, number])[];
export declare const legalBoards: (state: State) => number[];
export declare const legalMoves: (state: State) => number[];
/** The same state when the move is not legal. */
export declare function play(state: State, index: number): State;
