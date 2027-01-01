export declare const categories: readonly ["Ones", "Twos", "Threes", "Fours", "Fives", "Sixes", "Three of a kind", "Four of a kind", "Full house", "Small straight", "Large straight", "Yahtzee", "Chance"];
export type Category = typeof categories[number];
export type Scores = Partial<Record<Category, number>>;
export type Card = {
    scores: Scores;
};
/** The five dice of the turn in progress. `rolls` is how many times they were rolled. */
export type Turn = {
    dice: number[];
    held: boolean[];
    rolls: number;
};
export type State = Turn & Card & {
    finished: boolean;
    /** The category scored most recently. Older saves do not have it. */
    last?: Category;
};
export declare function fresh(): State;
export declare function score(category: Category, dice: number[]): number;
export declare const upperTotal: (s: Card) => number;
export declare const upperGoal = 63;
export declare const upperBonus: (s: Card) => 0 | 35;
export declare function total(s: Card): number;
export declare function roll(s: State, random: () => number): State;
export declare function hold(s: State, i: number): State;
export declare function choose(s: State, c: Category): State;
