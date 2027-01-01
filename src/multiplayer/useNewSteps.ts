import {useRef} from 'react';

/** A player can act several times in a row, and the list of their steps grows. Gives only what is new since the match last changed. */
export function useNewSteps<Step>(position: string, steps: Step[]): Step[] {
  const told = useRef<{position: string; from: number; steps: Step[]}>({position: '', from: 0, steps: []}), before = told.current;
  if (before.position !== position) {
    // This device can have missed turns. Then the list is a new one, even when the same player made it.
    const more = steps.length > before.steps.length && before.steps.every((step, at) => JSON.stringify(step) === JSON.stringify(steps[at]));
    told.current = {position, from: more ? before.steps.length : 0, steps};
  }
  return steps.slice(told.current.from);
}
