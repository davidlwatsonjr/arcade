// Seats 1 and 2 own discs of the same value.
export function openingBoard() {
  const board = Array(64).fill(0);
  board[28] = board[35] = 1;
  board[27] = board[36] = 2;
  return board;
}

export function captures(board, target, seat) {
  if (board[target] !== 0) return [];
  const opponent = 3 - seat;
  const result = [];
  for (const [dx, dy] of [[-1,-1],[0,-1],[1,-1],[-1,0],[1,0],[-1,1],[0,1],[1,1]]) {
    let x = target % 8 + dx;
    let y = Math.floor(target / 8) + dy;
    const line = [];
    while (x >= 0 && x < 8 && y >= 0 && y < 8) {
      const index = y * 8 + x;
      if (board[index] === seat) result.push(...line);
      if (board[index] !== opponent) break;
      line.push(index);
      x += dx;
      y += dy;
    }
  }
  return result;
}

export function playReversi(match, target, seat) {
  if (!Number.isInteger(target)) return false;
  const board = match.board;
  const flipped = captures(board, target, seat);
  if (!flipped.length) return false;
  board[target] = seat;
  for (const index of flipped) board[index] = seat;

  const opponent = 3 - seat;
  if (board.some((_, index) => captures(board, index, opponent).length)) {
    match.turn = opponent;
  } else if (!board.some((_, index) => captures(board, index, seat).length)) {
    const balance = board.reduce((total, disc) => total + (disc === 1 ? 1 : disc === 2 ? -1 : 0), 0);
    match.outcome = balance === 0 ? 'draw' : balance > 0 ? 1 : 2;
    match.finishReason = 'played';
  }
  return true;
}
