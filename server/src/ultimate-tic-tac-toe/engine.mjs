// The rules of Ultimate Tic-Tac-Toe, shared by the solo game and matches.
// Cells are numbered 0–80, board by board; boards and cells run from top left.
export const lines = [[0, 1, 2], [3, 4, 5], [6, 7, 8], [0, 3, 6], [1, 4, 7], [2, 5, 8], [0, 4, 8], [2, 4, 6]];
const won = (marks, [a, b, c]) => marks[a] && marks[a] !== 'draw' && marks[a] === marks[b] && marks[a] === marks[c];
// One board from its nine cells, or the game from its nine boards: a drawn board counts for neither side.
const settle = marks => {
  const line = lines.find(line => won(marks, line));
  return line ? marks[line[0]] : marks.every(Boolean) ? 'draw' : null;
};

export const fresh = () => ({ cells: Array(81).fill(null), boards: Array(9).fill(null), target: null, turn: 'X', winner: null, moves: 0 });
export const outcome = settle;
export const overall = settle;
export const winningLines = boards => lines.filter(line => won(boards, line));

export const legalBoards = ({ winner, target, boards }) => winner ? []
  : target !== null && !boards[target] ? [target]
    : boards.flatMap((result, board) => result === null ? [board] : []);
export const legalMoves = state => legalBoards(state).flatMap(board =>
  Array.from({ length: 9 }, (_, cell) => board * 9 + cell).filter(index => !state.cells[index]));

export function play(state, index) {
  if (state.winner || !Number.isInteger(index) || !legalMoves(state).includes(index)) return state;
  const cells = [...state.cells], boards = [...state.boards], board = Math.floor(index / 9), next = index % 9;
  cells[index] = state.turn;
  boards[board] = outcome(cells.slice(board * 9, board * 9 + 9));
  return { cells, boards, target: boards[next] ? null : next, turn: state.turn === 'X' ? 'O' : 'X',
    winner: overall(boards), moves: state.moves + 1, last: index };
}
