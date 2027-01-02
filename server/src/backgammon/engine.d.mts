export type Side = 0 | 1;
export type Move = { from: number | 'bar'; to: number | 'off'; die: number };
/** Side 0's checkers are positive numbers and move down from point 23. */
export type Board = { board: number[]; bar: [number, number]; off: [number, number] };
export type State = Board & { turn: Side; dice: number[]; rolled: boolean; winner: Side | null };
export declare const fresh: () => State;
export declare const flip: (board: Board) => Board;
export declare const flipMove: (move: Move) => Move;
export declare function single(state: State): Move[];
export declare function apply<S extends State>(state: S, move: Move): S;
export declare function options(state: State): Move[];
export declare const die: (random: () => number) => number;
export declare function rollDice(random: () => number): number[];
