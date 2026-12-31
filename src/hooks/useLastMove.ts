import {useLayoutEffect, useRef, useState} from 'react';

type Move = {last: number; flipped: readonly number[]};
type Seen = Move & {boardId: string; cells: readonly unknown[]};
const none: Move = {last: -1, flipped: []};
const key = (boardId: string) => 'arcade:last-placement:' + boardId;
/** What this tab last showed for a board, so a refresh keeps the marker. */
function recall(boardId: string, size: number): Seen | undefined {
  try {
    const seen = JSON.parse(sessionStorage.getItem(key(boardId)) ?? 'null') as Seen | null;
    if (seen?.cells.length === size && Number.isInteger(seen.last)) return {...none, ...seen, boardId};
  } catch {/* Storage may be blocked or corrupt. */}
}

/** The one cell a single move filled and the pieces it flipped to its own color. A restore can change anything, which marks nothing. */
export function lastMove(before: readonly unknown[], after: readonly unknown[]): Move {
  const changed = after.flatMap((cell, i) => cell !== before[i] ? [i] : []);
  const placed = changed.filter(i => !before[i]);
  if (placed.length !== 1 || changed.some(i => after[i] !== after[placed[0]])) return none;
  return {last: placed[0], flipped: changed.filter(i => i !== placed[0])};
}

export function useLastMove(cells: readonly unknown[], boardId: string): Move {
  const previous = useRef<Seen>({...none, boardId: '', cells: []});
  const [shown, setShown] = useState(none);
  useLayoutEffect(() => {
    if (!cells.length) return;
    let old = previous.current;
    if (old.boardId !== boardId || old.cells.length !== cells.length) old = recall(boardId, cells.length) ?? {...none, boardId, cells};
    const changed = cells.some((cell, i) => cell !== old.cells[i]);
    if (old === previous.current && !changed) return;
    const seen = {...(changed ? lastMove(old.cells, cells) : old), boardId, cells};
    previous.current = seen;
    setShown(seen);
    try {sessionStorage.setItem(key(boardId), JSON.stringify(seen));} catch {/* The marker still works until a refresh. */}
  }, [cells, boardId]);
  return shown;
}
