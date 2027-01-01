import type { Chess } from 'chess.js';
export type Ending = 'checkmate' | 'stalemate' | 'insufficient material' | 'threefold repetition' | 'fifty-move rule';
/** The position after these moves from the start. Throws on an illegal move. */
export declare function replay(moves: readonly string[]): Chess;
/** Why the game is over, or null while it goes on. Every reason but checkmate is a draw. */
export declare function ending(game: Chess): Ending | null;
