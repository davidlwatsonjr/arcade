import {useState, type ReactNode} from 'react';
import {DisclosureChevron} from '../components/DisclosureChevron';

/** The result of the last round stays readable while the next one is played. */
export function LastRound({open, title, children}: {open: boolean; title: string; children: ReactNode}) {
  // Later changes leave it as the player has it.
  const [atFirst] = useState(open);
  return <details className="match-last-round" open={atFirst || undefined}><summary>{title} <DisclosureChevron /></summary>{children}</details>;
}

/** The latest round whose result this browser tab has shown. A player can be away while a round ends and the next one starts. */
export function useSeenRound(id: string) {
  const key = 'arcade:seen-round:' + id;
  const [seen, setSeen] = useState(() => {try {return Number(sessionStorage.getItem(key)) || 0;} catch {return 0;}});
  return [seen, (round: number) => {
    setSeen(round);
    try {sessionStorage.setItem(key, String(round));} catch {/* It is only told again after a reload. */}
  }] as const;
}

/** The match status as a sentence. */
export const sentence = (status: string) => status.endsWith('…') ? status : status + '.';
