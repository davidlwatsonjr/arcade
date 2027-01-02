export type Suit = 'S' | 'H' | 'D' | 'C';
export type Card = {
    id: string;
    rank: number;
    suit: Suit;
};
export type Side = 0 | 1;
export type Phase = 'discard' | 'peg' | 'round-end' | 'match-end';
export type Kind = 'fifteen' | 'thirty-one' | 'alike' | 'run' | 'flush' | 'nobs' | 'heels' | 'go' | 'last';
/** One thing that scores, and the cards that make it. */
export type Item = {
    kind: Kind;
    points: number;
    cards: Card[];
};
/** One thing that happened in an action, in order. `counted` has the points of the non-dealer's hand, the dealer's hand and the crib, as far as they were counted. */
export type Step = {
    kind: 'starter';
    card: Card;
} | {
    kind: 'played';
    side: Side;
    card: Card;
    count: number;
} | {
    kind: 'scored';
    side: Side;
    item: Item;
} | {
    kind: 'go';
    side: Side;
} | {
    kind: 'new-count';
} | {
    kind: 'counted';
    points: number[];
} | {
    kind: 'won';
    side: Side;
};
/** One deal between seats 0 and 1, with the running scores. */
export type Hand = {
    hands: [Card[], Card[]];
    /** The four cards each player kept, for counting after pegging. */
    original: [Card[], Card[]];
    crib: Card[];
    deck: Card[];
    starter: Card | null;
    dealer: Side;
    turn: Side;
    phase: Phase;
    scores: [number, number];
    round: number;
    count: number;
    sequence: Card[];
    passed: [boolean, boolean];
    last: Side | null;
    played: Card[];
    winner: Side | null;
    /** His heels and everything pegged this hand. */
    events?: (Item & {
        side: Side;
    })[];
    /** The cards of the count that just ended, until the next card is played. */
    shown?: Card[];
    /** How many of the three hands were counted: the non-dealer's, the dealer's, then the crib. Older saves do not say. */
    counted?: number;
    /** What the last action did. */
    steps?: Step[];
};
/** Reaching this many points wins the match at once. */
export declare const winningScore = 121;
export declare const pip: (card: Card) => number;
export declare const points: (items: Item[]) => number;
export declare function deck(random: () => number): Card[];
export declare function deal(scores: [number, number], dealer: Side, round: number, random: () => number): Hand;
export declare function combos<T>(list: T[], size: number): T[][];
/** Everything a hand or crib scores with the starter. */
export declare function handItems(hand: Card[], starter: Card, crib?: boolean): Item[];
export declare const scoreHand: (hand: Card[], starter: Card, crib?: boolean) => number;
/** What the last card of a pegging count scores. */
export declare function pegItems(sequence: Card[]): Item[];
/** Adds the points, and ends the match at once at the winning score. */
export declare function award<T extends Hand>(s: T, side: Side, items: Item[]): T;
/** Sends two cards to the crib. The second player to do so also turns the starter. Returns null when that is not allowed. */
export declare function discard<T extends Hand>(s: T, side: Side, ids: string[]): T | null;
export declare const allowed: (s: Hand, side: Side) => Card[];
/** Plays a card for the seat to move. Returns null when that is not allowed. */
export declare function peg<T extends Hand>(s: T, id: string): T | null;
/** Says Go for the seat to move. Returns null while a card can be played. */
export declare function go<T extends Hand>(s: T): T | null;
