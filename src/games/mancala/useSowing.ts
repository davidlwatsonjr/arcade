import {useLayoutEffect, useState} from 'react';
import {lastMove, path, sow, type State} from '../../../server/src/mancala/engine.mjs';

const stillMotion = () => document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Shows a new move one seed at a time. Returns null when the board can be shown as it is. */
export function useSowing(s: State) {
  const [shown, setShown] = useState(s);
  const [placed, setPlaced] = useState(0);
  const last = lastMove(s);
  const way = last ? path(last.from, last.seeds) : [];
  useLayoutEffect(() => {
    if (s === shown) return;
    // Anything but one move from the shown board, such as a new game or a restored save, appears at once.
    if (!last || stillMotion() || sow(shown, last.from).pits.some((seeds, pit) => seeds !== s.pits[pit])) {setShown(s); return;}
    let count = 0;
    setPlaced(0);
    const timer = setInterval(() => {
      if (++count > way.length) setShown(s);
      else setPlaced(count);
    }, Math.min(150, 1500 / way.length));
    return () => clearInterval(timer);
  }, [s, shown]);
  if (s === shown || !last) return null;
  const pits = [...shown.pits];
  pits[last.from] = 0;
  for (const pit of way.slice(0, placed)) pits[pit]++;
  return {pits, falling: placed ? way[placed - 1] : undefined};
}
