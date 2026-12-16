import {useLayoutEffect, useRef, useState} from 'react';

// Only mark an unambiguous placement. A restore can change several cells.
export function useLastPlacement(cells: readonly unknown[], boardId = '') {
  const previous = useRef({ cells, boardId });
  const [last, setLast] = useState(-1);
  useLayoutEffect(() => {
    const old = previous.current;
    previous.current = {cells,boardId};
    if (old.boardId !== boardId || old.cells.length !== cells.length) {
      setLast(-1);
      return;
    }
    if (cells.every((cell,i)=>cell === old.cells[i])) return;
    const placed = cells.flatMap((cell,i)=>cell && !old.cells[i] ? [i] : []);
    setLast(placed.length === 1 ? placed[0] : -1);
  }, [cells, boardId]);
  return last;
}
