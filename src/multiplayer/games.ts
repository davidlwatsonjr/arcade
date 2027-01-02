/** The six original games. Pilot.tsx draws their boards itself. */
const original = {
  'tic-tac-toe': 'Tic-Tac-Toe', 'connect-four': 'Connect Four', reversi: 'Reversi',
  hangman: 'Hangman', 'word-tiles': 'Word Tiles', 'rock-paper-scissors': 'Rock, Paper, Scissors',
};
/**
 * Every later game: its title here and its board in boards.tsx, which does not
 * compile without it. Add a game only once the deployed API supports it.
 * The push worker bundles this file, so import no boards here.
 */
export const later = {checkers: 'Checkers', yahtzee: 'Yahtzee', 'ultimate-tic-tac-toe': 'Ultimate Tic-Tac-Toe', battleship: 'Battleship', memory: 'Memory', uno: 'Uno', dominoes: 'Dominoes', mancala: 'Mancala', 'chinese-checkers': 'Chinese Checkers', tonk: 'Tonk', chess: 'Chess', farkle: 'Farkle', backgammon: 'Backgammon', 'go-fish': 'Go Fish', 'gin-rummy': 'Gin Rummy', cribbage: 'Cribbage'};

export const titles: Readonly<Record<string, string>> = {...original, ...later};
/** The one list of games offered for private matches: lobby, Friends, lists and push use it. */
export const multiplayerGames: ReadonlySet<string> = new Set(Object.keys(titles));
