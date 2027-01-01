export type Side = 0 | 1;
export type Suit = '♠' | '♥' | '♦' | '♣';
export type Card = { id: string; rank: number; suit: Suit };
export type Phase = 'draw' | 'action' | 'round-end';
type Pair<T> = [T, T];
type Random = () => number;
export type Table = {
  hands: Pair<Card[]>;
  /** Drawn from its end. */
  deck: Card[];
  discard: Card[];
  melds: Pair<Card[][]>;
  turn: Side;
  phase: Phase;
  /** A card taken from the discard pile cannot go back in the same turn. */
  drawnDiscardId: string | null;
  /** The card drawn this turn, from either pile. */
  drawnId?: string;
  /** How often the discard pile has become the stock this round. */
  reshuffles?: number;
};
export declare const unshuffled: () => Card[];
export declare const pip: (card: Card) => number;
export declare const total: (cards: Card[]) => number;
export declare const inOrder: (cards: Card[]) => Card[];
export declare function shuffle(random: Random, cards?: Card[]): Card[];
/** Three or four cards of one rank, or at least three of one suit in a row. The ace is low. */
export declare function meldValid(cards: Card[]): boolean;
/** The melds on the table that a card fits. */
export declare const fits: (table: Pick<Table, 'melds'>, card: Card) => { side: Side; index: number }[];
export declare function deal(random: Random): Table;
/** Which of the dealt hands total 50, which ends the round at once. */
export declare const naturals: (hands: Pair<Card[]>) => Pair<boolean>;
// Each step gives null when it is not legal now. The caller checks isOut() after playing cards.
/** No card means that the stock and the discard pile have both run out. */
export declare function drawCard<T extends Table>(table: T, from: 'stock' | 'discard', random: Random): { card: Card; table: T } | { card: null; table?: undefined } | null;
export declare function layMeld<T extends Table>(table: T, ids: string[]): { cards: Card[]; table: T } | null;
export declare function layOff<T extends Table>(table: T, id: string, side: Side, index: number): { card: Card; table: T } | null;
/** The turn passes unless this was the last card. */
export declare function discardCard<T extends Table>(table: T, id: string): { card: Card; table: T } | null;
/** Whether the player to move has no cards left, and so wins. */
export declare const isOut: (table: Table) => boolean;
/** Who wins when the player to move knocks. */
export declare const knockWinner: (table: Table) => Side;
