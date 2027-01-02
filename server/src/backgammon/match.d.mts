import type { Board, Move } from './engine.mjs';
/** Points count from the player's own side, where their checkers move down to 0. `steps` has every move of the turn. */
export type Action = { kind: 'roll' } | { kind: 'move'; steps: Move[] };
/** Everything is shown from the player's own side: their checkers are positive and their number comes first. `opening` has the
 * dice that decided who starts. `last` is the latest complete turn, without moves when the roll allowed none. */
export type View = Board & { turn: 1 | 2; dice: number[]; opening: [number, number][]; last: { seat: 1 | 2; dice: number[]; before: Board; moves: Move[] } | null; result: 1 | 2 | null };
