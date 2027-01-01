import { Chess } from 'chess.js';

// Knights and rooks walk until a hundred moves in a row had no capture and no pawn move. No position comes up three times.
export function quiet(moves) {
  const game = new Chess(), seen = new Map();
  const key = () => game.fen().split(' ').slice(0, 4).join(' ');
  const count = () => seen.set(key(), (seen.get(key()) ?? 0) + 1);
  count();
  for (const move of moves) { game.move(move); count(); }
  while (!game.isDrawByFiftyMoves()) {
    const next = game.moves({ verbose: true }).find(move => {
      if (move.piece === 'p' || move.captured) return false;
      const at = move.after.split(' ').slice(0, 4).join(' ');
      return (seen.get(at) ?? 0) < 2 && !/[+#]/.test(move.san);
    });
    game.move(next.san);
    count();
  }
  return game.history({ verbose: true }).map(move => [move.san, move.from + move.to]);
}
export const untilLast = moves => [moves.slice(0, -1).map(([san]) => san).join(' '), moves.at(-1)[1]];
/** Name, the moves before the last one, the last one, the result and its reason. */
export const endings = [
  ['checkmate by White', 'e4 e5 Bc4 Nc6 Qh5 Nf6', 'h5f7', 1, 'checkmate'],
  ['checkmate by Black', 'f3 e5 g4', 'd8h4', 2, 'checkmate'],
  ['stalemate', 'e3 a5 Qh5 Ra6 Qxa5 h5 h4 Rah6 Qxc7 f6 Qxd7+ Kf7 Qxb7 Qd3 Qxb8 Qh7 Qxc8 Kg6', 'c8e6', 'draw', 'stalemate'],
  ['a third repetition by White', 'e4 Nf6 Nf3 Ng8 Ng1 Nf6 Nf3 Ng8', 'f3g1', 'draw', 'threefold repetition'],
  ['a third repetition by Black', 'Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1', 'f6g8', 'draw', 'threefold repetition'],
  ['two kings left by White', 'g4 a5 b3 Ra7 Bb2 e5 Bxe5 a4 Bxc7 axb3 Bxd8 bxc2 Qxc2 Kxd8 Qxh7 Rxa2 Qxg7 Rxd2 Kxd2 Rxh2 Qxf7 Rxh1 Qxd7+ Nxd7 Ra2 Rxg1 Na3 Bxa3 Rxa3 Rxg4 e4 Rxe4 Ra1 Nb6 Bg2 Re5 Bxb7 Bxb7 Rc1 Nf6 Rd1 Ke8 Kc2 Re3 fxe3 Be4+ Rd3 Bxd3+ Kxd3 Nfd5 Ke4 Nxe3', 'e4e3', 'draw', 'insufficient material'],
  ['one knight left by Black', 'c3 a5 b4 axb4 cxb4 Rxa2 Rxa2 e5 Ra5 Bxb4 Rxe5+ Ne7 Rxe7+ Bxe7 Qb3 Rf8 Qxb7 Bxb7 h4 Bxg2 Bxg2 Bxh4 Rxh4 Qxh4 Ba8 Qxf2+ Kxf2 c5 Na3 f5 e4 fxe4+ Kg2 c4 Nxc4 g6 Bxe4 Rh8 Bxg6+ hxg6 Nh3 Rxh3 Kxh3 Na6 Nb6 g5 Nxd7 Kxd7 d3 Nb4 Bxg5 Nxd3 Bf4', 'd3f4', 'draw', 'insufficient material'],
  ['fifty quiet moves each, ended by Black', ...untilLast(quiet([])), 'draw', 'fifty-move rule'],
  ['fifty quiet moves each, ended by White', ...untilLast(quiet(['e4'])), 'draw', 'fifty-move rule'],
];
