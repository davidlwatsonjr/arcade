export type Tile = {
    a: number;
    b: number;
    id: string;
};
export type End = 'left' | 'right';
/** A table of two or more seats, counted from 0. `passes` counts the passes in a row. */
export type Table = {
    hands: Tile[][];
    chain: Tile[];
    left: number | null;
    right: number | null;
    turn: number;
    passes: number;
};
export declare const pips: (hand: Tile[]) => number;
export declare const makeSet: () => Tile[];
/** The seat that starts: the one with the highest double, or else with the most pips on one tile. Equal pips go to the higher end. */
export declare function starter(hands: Tile[][]): number;
/** Seven tiles for each seat. With fewer than four seats, the others stay out of play. */
export declare function deal(seats: number, random: () => number): Table;
/** Every tile of a hand that fits, with each end it fits. The opening tile always goes to the right. */
export declare function options(s: Pick<Table, 'left' | 'right'>, hand: Tile[]): {
    tile: Tile;
    side: End;
}[];
/** Places a tile of the seat to move, or returns null when it does not fit there. */
export declare function place(s: Table, id: string, side: End): Table | null;
/** Passes, or returns null when a tile of the seat to move fits. */
export declare const passTurn: (s: Table) => Pick<Table, "turn" | "passes"> | null;
/** The seats with the fewest pips once every seat has passed in a row, or null while play goes on. */
export declare function blocked(s: Table): number[] | null;
