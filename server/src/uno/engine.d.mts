export type Color = 'red' | 'blue' | 'green' | 'yellow';
export type Kind = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | 'skip' | 'reverse' | 'draw2' | 'wild' | 'wild4';
export type Card = {
    id: number;
    color: Color | null;
    kind: Kind;
};
/** A table of two or more seats, counted from 0. `drawnId` is the card that the player to move just drew. */
export type Table = {
    hands: Card[][];
    stock: Card[];
    discard: Card[];
    color: Color;
    turn: number;
    direction: 1 | -1;
    drawnId: number | null;
};
export declare const colors: Color[];
export declare const advance: (seat: number, direction: 1 | -1, steps: number, seats: number) => number;
export declare function deck(random: () => number): Card[];
/** Seven cards for each seat. The opening card is always a number. */
export declare function deal(seats: number, random: () => number): Table;
export declare function canPlay(s: Pick<Table, 'hands' | 'discard' | 'color' | 'turn' | 'drawnId'>, c: Card, who?: number): boolean;
/** Gives a seat up to `n` cards. An empty stock is made again from the discard pile, except its top card. */
export declare function drawMany(s: Table, who: number, n: number, random: () => number): Pick<Table, 'hands' | 'stock' | 'discard'>;
/** Plays a card, or returns null when it cannot be. `other` is the next seat. It still has to draw `penalty` cards, and
 * `missed` says whether it loses its turn. With two seats, a reverse does that too. */
export declare function playCard(s: Table, id: number, choice?: Color): {
    table: Table;
    card: Card;
    other: number;
    penalty: number;
    missed: boolean;
} | null;
/** Draws one card, or returns null after an earlier draw in this turn. The turn stays only while the card can be played. */
export declare function drawCard(s: Table, random: () => number): {
    table: Table;
    card: Card | null;
} | null;
/** Ends the turn after a draw, or returns null before one. */
export declare const passTurn: (s: Table) => Pick<Table, "turn" | "drawnId"> | null;
