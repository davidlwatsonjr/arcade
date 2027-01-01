import {useRef, type ReactNode} from 'react';

/** The status line of a later game's board. Each event is announced once: a text that returns after
 * "Sending…" or "Offline" is shown again without being read again, and the page itself announces "Offline". */
export function MatchMessage({position, status, over, children}: {
  /** Changes whenever the match does. */
  position: string;
  /** The match status, when that is what the line shows. */
  status?: string; over: boolean; children: ReactNode;
}) {
  const text = [children].flat().join('');
  const line = useRef({position: '', text: '', status: false, live: true, said: new Set<string>()});
  const before = line.current;
  if (before.position !== position || before.text !== text) {
    const said = before.position === position ? before.said : new Set<string>();
    line.current = {position, text, status: !!status, said: new Set(said).add(text),
      live: status !== 'Offline' && !(before.status && said.has(text))};
  }
  return <div className="arc-message" role="status" aria-live={over || !line.current.live ? 'off' : 'polite'}>{text}</div>;
}
