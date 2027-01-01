/** `ships` has the ship on each square, or -1. `last` is the latest shot at this fleet. Older saves have none. */
export type Fleet = {
    ships: number[];
    shots: boolean[];
    last?: number;
};
export type Direction = 'across' | 'down';
export declare const sizes: number[];
export declare const names: string[];
export declare const water: () => number[];
export declare const fleetOf: (ships: number[]) => Fleet;
/** The layout with one ship placed or moved, or null when it does not fit there. */
export declare function put(ships: number[], id: number, bow: number, direction: Direction): number[] | null;
export declare function fleet(random: () => number): Fleet;
export declare const unplaced: (ships: number[]) => number[];
export declare function siteOf(ships: number[], id: number): {
    bow: number;
    direction: Direction;
} | null;
export declare const sunk: (f: Fleet, id: number) => boolean;
export declare const remaining: (f: Fleet) => number;
/** One shot at a fleet, or null when the square was tried before or is off the board. */
export declare function shoot(f: Fleet, target: number): Fleet | null;
export type Seen = null | 'miss' | 'hit' | number;
/** What the player who fires may know: each square is null until it is fired at, then 'miss', 'hit', or the number of the ship once all of it is hit. A hit does not say which ship it was. */
export declare const seenBy: (f: Fleet) => Seen[];
