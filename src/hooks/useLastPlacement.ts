import {useLayoutEffect, useRef, useState} from 'react';

type Seen = {boardId: string; cells: readonly unknown[]; last: number};
const key = (boardId: string) => 'arcade:last-placement:' + boardId;
/** What this tab last showed for a board, so a refresh keeps the marker. */
function recall(boardId: string, size: number): Seen | undefined {
  try {
    const seen = JSON.parse(sessionStorage.getItem(key(boardId)) ?? 'null') as Seen | null;
    if (seen?.cells.length === size && Number.isInteger(seen.last)) return {...seen, boardId};
  } catch {/* Storage may be blocked or corrupt. */}
}

/** The one cell a single move filled, or -1. A move may flip other pieces to its own color, but a restore can change anything. */
export function placement(before: readonly unknown[], after: readonly unknown[]) {
  const placed = after.flatMap((cell, i) => cell && !before[i] ? [i] : []);
  const oneMove = placed.length === 1 && after.every((cell, i) => cell === before[i] || cell === after[placed[0]]);
  return oneMove ? placed[0] : -1;
}

export function useLastPlacement(cells: readonly unknown[], boardId: string) {
  const previous = useRef<Seen>({boardId: '', cells: [], last: -1});
  const [last, setLast] = useState(-1);
  useLayoutEffect(() => {
    if (!cells.length) return;
    let old = previous.current;
    if (old.boardId !== boardId || old.cells.length !== cells.length) old = recall(boardId, cells.length) ?? {boardId, cells, last: -1};
    const changed = cells.some((cell, i) => cell !== old.cells[i]);
    const now = changed ? placement(old.cells, cells) : old.last;
    setLast(now);
    if (old === previous.current && !changed) return;
    previous.current = {boardId, cells, last: now};
    try {sessionStorage.setItem(key(boardId), JSON.stringify({cells, last: now}));} catch {/* The marker still works until a refresh. */}
  }, [cells, boardId]);
  return last;
}
