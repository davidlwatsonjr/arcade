export type Card = { rank: number; suit: number };
export type Seat = 0 | 1;
/** Cards are drawn from the end of `deck`. */
export type Table = { hands: Card[][]; deck: Card[]; books: number[][]; turn: Seat };
/** What one ask did. `drew` is the rank drawn, or null when cards were given or the stock is empty. */
export type Asked = {
  seat: Seat; rank: number; given: number; drew: number | null;
  /** The books laid down, and the cards drawn into an empty hand. */
  made: { seat: Seat; rank: number }[]; refills: { seat: Seat; rank: number }[];
  /** The same player asks again. */
  again: boolean;
};
export declare function shuffle(random: () => number): Card[];
/** Seven cards each. A book that was dealt is laid down at once. */
export declare function deal(deck: Card[]): Table;
/** The seat to move holds this rank. */
export declare const hasRank: (table: Table, rank: number) => boolean;
/** All 13 books are laid down. */
export declare const finished: (table: Table) => boolean;
/** Returns null when the seat to move does not hold the rank, or the game is over. */
export declare function ask(table: Table, rank: number): { table: Table; event: Asked } | null;
