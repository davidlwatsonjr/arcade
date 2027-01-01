import type { Card, Phase } from './engine.mjs';
/** A card by its ID. `seat` and `meld` name a meld on the table. */
export type Action = { kind: 'draw'; from: 'stock' | 'discard' } | { kind: 'meld'; cards: string[] } | { kind: 'layoff'; card: string; seat: 1 | 2; meld: number } | { kind: 'discard'; card: string } | { kind: 'knock' };
/** A card drawn from the stock is there only for the seat that drew it. It is null when no cards were left. */
export type Event = { seat: 1 | 2 } & ({ kind: 'draw'; from: 'stock' | 'discard'; card?: Card | null; reshuffled?: boolean } | { kind: 'meld'; cards: Card[] } | { kind: 'layoff'; card: Card; to: 1 | 2 } | { kind: 'discard'; card: Card } | { kind: 'knock' });
export type View = {
  turn: 1 | 2; phase: Phase; hand: Card[]; other: number; stock: number; top: Card | null;
  /** Seat 1's melds, then seat 2's. */
  melds: [Card[][], Card[][]];
  /** The card this seat drew in its current turn, and the one it cannot discard because it took it from the discard pile. */
  drawnId: string | null; locked: string | null;
  /** The stock is not made again after this one: when it runs out, the lower hand wins. */
  lastStock: boolean;
  /** What the latest player did in their turn. */
  last: Event[];
  result: 1 | 2 | 'draw' | null;
  /** Only once the round was played out. Both hands and their totals, seat 1 first. */
  end?: { why: 'natural' | 'out' | 'knock' | 'stock'; hands: [Card[], Card[]]; totals: [number, number] };
};
