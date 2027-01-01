import {useEffect, useLayoutEffect, useState} from 'react';
import {lastMove, path, sow, type State} from '../../../server/src/mancala/engine.mjs';

const stillMotion = () => document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Time to read a move when the next one is already there. */
const pause = 1200;

/** Shows a new move one seed at a time. `state` is the state to show, and `sowing` is null when it can be shown as it is.
 * A move that arrives during the sowing waits for it, so that no move is skipped. */
export function useSowing<S extends State>(latest: S): {state: S; sowing: {pits: number[]; falling?: number} | null} {
  const [s, setState] = useState(latest);
  const [shown, setShown] = useState<State>(latest);
  const [placed, setPlaced] = useState(0);
  const [held, setHeld] = useState(false);
  if (latest !== s) {
    // A new game appears at once.
    if (!latest.last) {setState(latest); setShown(latest); setHeld(false);}
    else if (s !== shown) {if (!held) setHeld(true);}
    else if (!held) setState(latest);
  }
  useEffect(() => {
    if (!held || s !== shown) return;
    const timer = setTimeout(() => setHeld(false), pause);
    return () => clearTimeout(timer);
  }, [held, s, shown]);
  const last = lastMove(s);
  const way = last ? path(last.from, last.seeds) : [];
  useLayoutEffect(() => {
    if (s === shown) return;
    // Anything but one move from the shown board, such as a restored save, appears at once.
    if (!last || stillMotion() || sow(shown, last.from).pits.some((seeds, pit) => seeds !== s.pits[pit])) {setShown(s); return;}
    let count = 0;
    setPlaced(0);
    const timer = setInterval(() => {
      if (++count > way.length) setShown(s);
      else setPlaced(count);
    }, Math.min(150, 1500 / way.length));
    return () => clearInterval(timer);
  }, [s, shown]);
  if (s === shown || !last) return {state: s, sowing: null};
  const pits = [...shown.pits];
  pits[last.from] = 0;
  for (const pit of way.slice(0, placed)) pits[pit]++;
  return {state: s, sowing: {pits, falling: placed ? way[placed - 1] : undefined}};
}
