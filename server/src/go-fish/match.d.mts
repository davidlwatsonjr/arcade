export type Action = { kind: 'ask'; rank: number };
/** `card` is the rank drawn. It is only there for the seat that drew it, or when it was the rank asked for. */
export type Event = {
  seat: 1 | 2; rank: number; given: number; drew: boolean; card?: number; again: boolean;
  made: { seat: 1 | 2; rank: number }[]; refills: { seat: 1 | 2; card?: number }[];
};
/** `hand` is ranks in order, `books` is by seat, and `last` has every ask since the turn came to the latest player. */
export type View = { turn: 1 | 2; hand: number[]; other: number; stock: number; books: [number[], number[]]; last: Event[]; result: 1 | 2 | null };
