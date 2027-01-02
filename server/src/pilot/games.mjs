// The one list of Games that support private two-player Matches. Creating,
// moving, rematches, guest re-invitation, push and Friends all read it.
//
// The six original Games keep their own stored fields and rules in matches.mjs.
// Every later Game is one entry here with these functions, and nothing else in
// shared code. See "Add a two-player game" in server/README.md.
//
//   create(random)                     first state, dealt once both seats are filled
//   valid(action)                      shape check; false answers 400
//   play(state, seat, action, random)  next state, or null for 409
//   toAct(state)                       seats that can act now: [1], [2] or [1, 2]
//   outcome(state)                     null, 1, 2 or 'draw'
//   view(state, seat, ended)           the only fields that seat may see
//
// A Game with several rounds keeps the current number in `state.round` and
// continues with the action {kind: 'next', round}.
import { checkers } from '../checkers/match.mjs';
import { ultimateTicTacToe } from '../ultimate-tic-tac-toe/match.mjs';
import { yahtzee } from '../yahtzee/match.mjs';
import { battleship } from '../battleship/match.mjs';
import { memory } from '../memory/match.mjs';
import { uno } from '../uno/match.mjs';
import { dominoes } from '../dominoes/match.mjs';
import { mancala } from '../mancala/match.mjs';
import { chess } from '../chess/match.mjs';
import { chineseCheckers } from '../chinese-checkers/match.mjs';
import { tonk } from '../tonk/match.mjs';
import { farkle } from '../farkle/match.mjs';
import { ginRummy } from '../gin-rummy/match.mjs';
import { backgammon } from '../backgammon/match.mjs';
import { goFish } from '../go-fish/match.mjs';
import { cribbage } from '../cribbage/match.mjs';

const original = Object.freeze({});
export const games = new Map([
  ...['tic-tac-toe', 'connect-four', 'reversi', 'hangman', 'rock-paper-scissors', 'word-tiles'].map(game => [game, original]),
  ['checkers', checkers],
  ['yahtzee', yahtzee],
  ['battleship', battleship],
  ['memory', memory],
  ['ultimate-tic-tac-toe', ultimateTicTacToe],
  ['uno', uno],
  ['dominoes', dominoes],
  ['mancala', mancala],
  ['chess', chess],
  ['chinese-checkers', chineseCheckers],
  ['tonk', tonk],
  ['farkle', farkle],
  ['gin-rummy', ginRummy],
  ['backgammon', backgammon],
  ['go-fish', goFish],
  ['cribbage', cribbage],
]);

export const isOriginal = game => games.get(game) === original;
// The rules of a later Game, or undefined for an original or unknown one.
export const rulesFor = game => isOriginal(game) ? undefined : games.get(game);
