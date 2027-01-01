import {useRef, type ReactNode} from 'react';

/** The match status as a sentence. */
export const sentence = (status: string) => status.endsWith('…') ? status : status + '.';

/** The status line of a later game's board. Each event is announced once: a text that returns after
 * "Sending…" or "Offline" is shown again without being read again, and the page itself announces "Offline". */
export function MatchMessage({position, status, over, again, children}: {
  /** Changes whenever the match does. */
  position: string;
  /** The match status, when that is what the line shows. */
  status?: string; over: boolean;
  /** Changes to announce the same text once more, such as a second refusal. */
  again?: number; children: ReactNode;
}) {
  const text = [children].flat().join('');
  const line = useRef({position: '', text: '', again: undefined as number | undefined, status: false, live: true, said: new Set<string>()});
  const before = line.current;
  if (before.position !== position || before.text !== text || before.again !== again) {
    const said = before.position === position ? before.said : new Set<string>();
    line.current = {position, text, again, status: !!status, said: new Set(said).add(text),
      live: status !== 'Offline' && !(before.status && said.has(text))};
  }
  return <div className="arc-message" role="status" aria-live={over || !line.current.live ? 'off' : 'polite'}><span key={again}>{text}</span></div>;
}
