import type { Ending } from './engine.mjs';
export type Action = { kind: 'move'; from: string; to: string; promotion?: 'q' | 'r' | 'b' | 'n' };
export type View = { moves: string[]; turn: 1 | 2; result: 1 | 2 | 'draw' | null; reason?: Ending };
