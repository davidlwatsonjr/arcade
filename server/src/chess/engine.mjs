import { Chess } from 'chess.js';

// The rules of Chess, shared by solo and private matches. chess.js decides what is legal.
// Both package.json files pin the same exact version, so the two sides cannot disagree.

/** The position after these moves from the start. Repetition and the fifty-move count need the whole list. Throws on an illegal move. */
export function replay(moves) {
  const game = new Chess();
  for (const move of moves) game.move(move);
  return game;
}

/** Why the game is over, or null while it goes on. Every reason but checkmate is a draw. */
export function ending(game) {
  if (game.isCheckmate()) return 'checkmate';
  if (game.isStalemate()) return 'stalemate';
  if (game.isInsufficientMaterial()) return 'insufficient material';
  if (game.isThreefoldRepetition()) return 'threefold repetition';
  return game.isDrawByFiftyMoves() ? 'fifty-move rule' : null;
}
