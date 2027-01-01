export type Action = { kind: 'move'; from: string; to: string };
/** `pieces` has the holes of seat 1, then seat 2. `skipped` means the other player had no legal move, so the same seat moves again. */
export type View = { pieces: [string[], string[]]; turn: 1 | 2; last: { seat: 1 | 2; path: string[]; skipped: boolean } | null; result: 1 | 2 | null };
