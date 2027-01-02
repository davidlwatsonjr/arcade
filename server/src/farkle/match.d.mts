/** `dice` has positions in the current roll. */
export type Action = { kind: 'roll' } | { kind: 'bank' } | { kind: 'keep'; dice: number[] };
/** What just happened, while no dice are on the table. */
export type Last = { kind: 'keep' | 'bank'; seat: 1 | 2; points: number } | { kind: 'farkle'; seat: 1 | 2; points: number; dice: number[] };
export type View = { score: [number, number]; turn: 1 | 2; dice: number[]; kept: number; unbanked: number; last: Last | null; result: 1 | 2 | null };
