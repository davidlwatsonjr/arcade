import { matchesTitle } from './search';
import type { Game } from './organize';

export const tags: Record<string,string> = {
  'word-tiles': 'words letters crossword spelling scrabble word games words with friends word with friends',
  memory: 'matching pairs concentration flip tiles',
  hangman: 'words letters spelling guessing',
  'rock-paper-scissors': 'rps quick hands',
  spades: 'tricks bidding partners teams',
  tonk: 'rummy melds matching',
  dominoes: 'tiles matching',
  chess: 'strategy checkmate',
  checkers: 'strategy draughts jumps',
  backgammon: 'race dice strategy',
  'chinese-checkers': 'marbles race jumps strategy',
  hearts: 'tricks passing',
  solitaire: 'patience klondike',
  blackjack: '21 twenty one dealer',
  uno: 'shedding colors matching',
  'go-fish': 'pairs matching family',
  yahtzee: 'rolling combinations numbers',
  'tic-tac-toe': 'quick noughts crosses xo three in a row',
  'connect-four': 'strategy connect 4 discs four in a row',
  reversi: 'othello discs strategy',
  'gin-rummy': 'melds matching',
  euchre: 'tricks trump partners teams',
  cribbage: 'pegging counting numbers',
  battleship: 'strategy ships guessing coordinates',
  mancala: 'seeds counting strategy',
  farkle: 'rolling luck risk',
  sudoku: 'numbers logic grid',
  'sum-logic': 'numbers math arithmetic grid',
  wordle: 'words letters guessing daily',
  'spider-solitaire': 'patience suits sequences',
  'freecell-solitaire': 'patience free cell strategy',
  'ultimate-tic-tac-toe': 'strategy noughts crosses nested',
  snake: 'reflexes quick action classic',
};

export function matchesGame(game: Pick<Game,'slug'|'name'|'category'>, query:string, onlinePlay:boolean) {
  return matchesTitle([game.name, game.category, tags[game.slug], onlinePlay ? 'multiplayer online friend' : ''].join(' '), query);
}
