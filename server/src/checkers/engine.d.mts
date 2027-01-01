export type Side = 1 | -1;
export type Board = number[][];
export type Move = {
    from: [number, number];
    to: [number, number];
    capture?: [number, number];
};
export type Square = [number, number];
export type Drawn = 'repetition' | 'moves';
export type LastMove = {
    side: Side;
    path: Square[];
    captured: Square[];
};
/** One game without the solo record. Everything after `finished` is optional: saves made before the draw rule do not have it. */
export type Play = {
    board: Board;
    turn: Side;
    forced: Square | null;
    finished: Side | 0 | 'draw';
    drawn?: Drawn;
    seen?: Record<string, number>;
    quiet?: number;
    last?: LastMove;
};
export declare const initial: () => Board;
export declare function movesFor(b: Board, side: Side, only?: [number, number]): Move[];
export declare function apply(b: Board, m: Move): Board;
export declare function winner(b: Board, turn: Side): Side | 0;
export declare const start: () => Play;
export declare const quietLimit = 80;
export declare const position: (b: Board, turn: Side) => string;
export declare const crowns: (before: Board, after: Board, m: Move) => boolean;
export declare function advance<G extends Play>(game: G, m: Move): G;
/** Plays one complete turn, from the first square to the last. Null when any step is illegal, or when the turn is not over or was over sooner. */
export declare function playTurn<G extends Play>(game: G, path: readonly Square[]): G | null;
