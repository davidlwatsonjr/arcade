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

/** Only marks an unambiguous placement. A restore can change several cells. */
export function useLastPlacement(cells: readonly unknown[], boardId: string) {
  const previous = useRef<Seen>({boardId: '', cells: [], last: -1});
  const [last, setLast] = useState(-1);
  useLayoutEffect(() => {
    if (!cells.length) return;
    let old = previous.current;
    if (old.boardId !== boardId || old.cells.length !== cells.length) old = recall(boardId, cells.length) ?? {boardId, cells, last: -1};
    let now = old.last;
    if (cells.some((cell, i) => cell !== old.cells[i])) {
      const placed = cells.flatMap((cell, i) => cell && !old.cells[i] ? [i] : []);
      now = placed.length === 1 ? placed[0] : -1;
    }
    setLast(now);
    if (old === previous.current && now === old.last && cells === old.cells) return;
    previous.current = {boardId, cells, last: now};
    try {sessionStorage.setItem(key(boardId), JSON.stringify({cells, last: now}));} catch {/* The marker still works until a refresh. */}
  }, [cells, boardId]);
  return last;
}
