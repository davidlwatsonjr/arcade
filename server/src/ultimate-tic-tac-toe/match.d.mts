import type { Mark, Result } from './engine.mjs';
export type Action = { kind: 'mark'; board: number; cell: number };
export type View = { cells: Mark[]; boards: Result[]; target: number | null; turn: 1 | 2; moves: number; result: 1 | 2 | 'draw' | null; last?: number };
