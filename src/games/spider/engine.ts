export type Suit = 'S' | 'H' | 'D' | 'C';
export type Card = { id: number; rank: number; suit: Suit; up: boolean };
export type Mode = 1 | 2 | 4;
export type Position = { tableau: Card[][]; stock: Card[]; completed: number; moves: number };
export type State = Position & {
  mode: Mode; wins: number; undo: Position[];
  // Older saves may lack the opening or have already discarded it from undo.
  opening?: Position; resigned?: boolean;
};
export type Transfer = { col: number; offset: number; to: number };

export const symbol = (s: Suit) => ({ S: '♠', H: '♥', D: '♦', C: '♣' })[s];
export const label = (r: number) => ({ 1: 'A', 11: 'J', 12: 'Q', 13: 'K' } as Record<number, string>)[r] || String(r);
export const finished = (s: State) => s.completed === 8 || s.resigned === true;

export function fresh(mode: Mode = 1, wins = 0, random = Math.random): State {
  const suits: Suit[] = mode === 1 ? ['S'] : mode === 2 ? ['S', 'H'] : ['S', 'H', 'D', 'C'];
  const deck = Array.from({ length: 104 }, (_, id) => ({
    id, rank: id % 13 + 1, suit: suits[Math.floor(id / 13) % suits.length], up: false
  }));
  for (let i = deck.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  const tableau = Array.from({ length: 10 }, (_, i) => {
    const p = deck.splice(0, i < 4 ? 6 : 5);
    p[p.length - 1].up = true;
    return p;
  });
  return { mode, wins, tableau, stock: deck, completed: 0, moves: 0, undo: [] };
}

export function movable(pile: Card[], offset: number) {
  return offset >= 0 && offset < pile.length &&
    pile.slice(offset).every((c, i, a) => c.up && (!i || a[i - 1].rank === c.rank + 1 && a[i - 1].suit === c.suit));
}

function snapshot(s: State): Position {
  return { tableau: s.tableau, stock: s.stock, completed: s.completed, moves: s.moves };
}

export function openingPosition(s: State): Position | undefined {
  if (s.opening) return s.opening;
  if (s.moves === 0 && s.completed === 0 && s.stock.length === 50) return snapshot(s);
  return s.undo[0]?.moves === 0 ? s.undo[0] : undefined;
}

export function replay(s: State): State {
  const opening = openingPosition(s);
  return opening ? { ...opening, mode: s.mode, wins: s.wins, undo: [], opening } : s;
}

export function resign(s: State): State {
  return finished(s) ? s : { ...s, resigned: true };
}

export function canMove(s: State, from: number, offset: number, to: number): boolean {
  if (finished(s) || from === to || !s.tableau[from] || !s.tableau[to] || !movable(s.tableau[from], offset)) return false;
  const top = s.tableau[to].at(-1);
  return !top || top.up && top.rank === s.tableau[from][offset].rank + 1;
}

export function canDeal(s: State): boolean {
  return !finished(s) && s.stock.length >= 10 && s.tableau.every(p => p.length > 0);
}

/** Enumerate every legal transfer using only exposed cards. Prefer useful moves
 * for hints without treating reversible or cross-suit moves as illegal. */
export function legalMoves(s: State): Transfer[] {
  if (finished(s)) return [];
  const transfers: Transfer[] = [];
  for (const [col, pile] of s.tableau.entries()) {
    for (let offset = pile.length - 1; offset >= 0 && movable(pile, offset); offset--) {
      for (let to = 0; to < s.tableau.length; to++)
        if (canMove(s, col, offset, to)) transfers.push({ col, offset, to });
    }
  }
  function priority({ col, offset, to }: Transfer) {
    const pile = s.tableau[col], top = s.tableau[to].at(-1);
    const reveals = offset > 0 && !pile[offset - 1].up;
    const joins = top?.suit === pile[offset].suit;
    return (reveals ? 8 : 0) + (joins ? 4 : 0) + (top ? 2 : 0) + (offset > 0 ? 1 : 0);
  }
  return transfers.sort((a, b) => priority(b) - priority(a));
}

function settle(s: State): State {
  let completed = s.completed;
  const tableau = s.tableau.map(p => {
    let a = p.slice();
    while (a.length >= 13) {
      const run = a.slice(-13);
      if (run[0].rank !== 13 || !movable(run, 0)) break;
      a = a.slice(0, -13);
      completed++;
      if (a.length) a[a.length - 1] = { ...a[a.length - 1], up: true };
    }
    return a;
  });
  return { ...s, tableau, completed, wins: s.wins + Number(completed === 8 && s.completed < 8) };
}

function advance(s: State, tableau: Card[][], stock: Card[]): State {
  return settle({
    ...s, tableau, stock, moves: s.moves + 1,
    opening: openingPosition(s), undo: [...s.undo, snapshot(s)].slice(-150)
  });
}

export function move(s: State, from: number, offset: number, to: number): State {
  if (!canMove(s, from, offset, to)) return s;
  const tableau = s.tableau.map(p => p.slice());
  tableau[to].push(...tableau[from].splice(offset));
  if (tableau[from].length) {
    const i = tableau[from].length - 1;
    tableau[from][i] = { ...tableau[from][i], up: true };
  }
  return advance(s, tableau, s.stock);
}

export function deal(s: State): State {
  if (!canDeal(s)) return s;
  const stock = s.stock.slice(), tableau = s.tableau.map(p => [...p, { ...stock.pop()!, up: true }]);
  return advance(s, tableau, stock);
}

export function undo(s: State): State {
  if (!s.undo.length || finished(s)) return s;
  return { ...s, ...s.undo[s.undo.length - 1], undo: s.undo.slice(0, -1) };
}
