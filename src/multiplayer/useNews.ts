import {useRef} from 'react';

/** A player can act several times in a row. Gives what is new in the list of their latest actions since the board last
 * changed. This device can have missed turns: then the list is a new one, even when the same player made it. */
export function useNews<T>(position: string, last: T[]): T[] {
  const told = useRef<{position: string; from: number; last: T[]}>({position: '', from: 0, last: []}), before = told.current;
  if (before.position !== position) {
    const more = last.length > before.last.length && before.last.every((event, i) => JSON.stringify(event) === JSON.stringify(last[i]));
    told.current = {position, from: more ? before.last.length : 0, last};
  }
  return last.slice(told.current.from);
}
