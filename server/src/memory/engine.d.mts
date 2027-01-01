/** `cards` has the symbol number on each tile. `open` and `matched` are tile positions. */
export type Board = {
    cards: number[];
    open: number[];
    matched: number[];
};
/** A shuffled board: the symbol number on each tile, with two tiles for each. */
export declare function shuffled(size: number, random: () => number): number[];
/** Turns one tile over, or returns null when it cannot be. The second tile says whether the two are a pair. */
export declare function flip(board: Board, tile: number): {
    open: number[];
    pair?: boolean;
} | null;
