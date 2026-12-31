import {useEffect} from 'react';
import {computerDelay} from '../accessibility/preferences';

/** Asks a worker for the computer's move and plays it after the computer pause.
 * A new question, or null, drops the last one, so a late answer is never played. Memoize the question.
 * `local` answers on this thread when the worker cannot run, so it must be quick. */
export function useComputerMove<Question>(question: Question | null, pause: number, open: () => Worker,
  local: (question: Question) => number, play: (move: number) => void) {
  useEffect(() => {
    if (question === null) return;
    let worker: Worker | undefined, move: number | undefined, ready = false;
    const go = () => {if (ready && move !== undefined) play(move);};
    const stand = () => {move = local(question); go();};
    const timer = setTimeout(() => {ready = true; go();}, computerDelay(pause));
    try {
      worker = open();
      worker.onmessage = event => {move = event.data; go();};
      worker.onerror = stand;
      worker.postMessage(question);
    } catch {stand();}
    return () => {clearTimeout(timer); worker?.terminate();};
  }, [question]);
}
