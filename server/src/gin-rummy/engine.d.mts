export type Suit = '♠' | '♥' | '♦' | '♣';
export type Card = {
    id: string;
    rank: number;
    suit: Suit;
};
export type Side = 0 | 1;
/** A hand split into melds and the cards left over, with what those count. */
export type Arrangement = {
    melds: Card[][];
    deadwood: Card[];
    points: number;
};
/** How a knock was scored. */
export type Settlement = {
    knocker: Arrangement;
    defender: Arrangement & {
        layoffs: Card[];
    };
    gin: boolean;
    undercut: boolean;
    points: number;
};
/** The current round between seats 0 and 1, with the running scores. */
export type Round = {
    hands: [Card[], Card[]];
    stock: Card[];
    discard: Card[];
    turn: Side;
    phase: 'draw' | 'discard' | 'round-end';
    /** The card just taken from the discard pile, which cannot be discarded this turn. */
    takenId: string | null;
    scores: [number, number];
    round: number;
    winner: Side | null;
    /** The card just drawn from either pile. */
    drawnId?: string;
    /** The last finished turn: the card taken from the discard pile, if any, and the discard. */
    last?: {
        took: Card | null;
        gave: Card;
    };
    /** Who knocked, and how it was scored. */
    knock?: {
        side: Side;
    } & Settlement;
};
export declare const pip: (card: Card) => number;
export declare const byRank: (a: Card, b: Card) => number;
export declare function deck(random: () => number): Card[];
export declare function meld(cards: Card[]): boolean;
/** The melds that leave the least deadwood. */
export declare function arrange(hand: Card[]): Arrangement;
export declare const deadwood: (hand: Card[]) => number;
/** Scores a knock. The defender gets the melds and layoffs that leave the least deadwood. */
export declare function settle(knocking: Card[], defending: Card[]): Settlement;
export declare function deal(scores: [number, number], round: number, turn: Side, random: () => number): Round;
/** Draws for the seat to move, or returns null when that is not allowed. */
export declare function draw<T extends Round>(s: T, source: 'stock' | 'discard'): T | null;
/** Discards, and knocks if asked. Returns null when that is not allowed. */
export declare function discardCard<T extends Round>(s: T, id: string, knock: boolean): T | null;
