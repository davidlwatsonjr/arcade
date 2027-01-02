import {useEffect, useRef, useState, type ReactNode} from 'react';
import {DisclosureChevron} from '../components/DisclosureChevron';

/** The result of the last round stays readable while the next one is played. */
export function LastRound({open, title, children}: {open: boolean; title: string; children: ReactNode}) {
  // Later changes leave it as the player has it.
  const [atFirst] = useState(open);
  return <details className="match-last-round" open={atFirst || undefined}><summary>{title} <DisclosureChevron /></summary>{children}</details>;
}

/** For a match of several rounds, where either player starts the next one with {kind: 'next', round}. */
export function useRounds<Action>({id, round, position, canAct, ended, finished, onNewRound, submit}: {
  id: string; round: number;
  /** Changes whenever the match does. */
  position: string;
  canAct: boolean;
  /** True while the result of `round` is on the table. */
  ended: boolean;
  /** The latest round that has ended. */
  finished?: number;
  /** Moves the focus to the new round: the button that started it is gone. */
  onNewRound: () => void;
  submit: (action: Action | {kind: 'next'; round: number}) => Promise<void>;
}) {
  const root = useRef<HTMLDivElement>(null);
  // The latest round whose result this browser tab has shown.
  const key = 'arcade:seen-round:' + id;
  const [seen, setSeen] = useState(() => {try {return Number(sessionStorage.getItem(key)) || 0;} catch {return 0;}});
  function see(round: number) {
    setSeen(round);
    try {sessionStorage.setItem(key, String(round));} catch {/* It is only told again after a reload. */}
  }
  useEffect(() => {if (ended) see(round);}, [ended, round]);

  const first = useRef({round, position});
  if (first.current.round !== round) first.current = {round, position};
  const shown = useRef(round);
  useEffect(() => {
    if (shown.current !== round) onNewRound();
    shown.current = round;
  }, [round]);

  /** A round ended and the next one started while this player was away. Told until their next action. */
  const missed = !ended && finished !== undefined && seen < finished;
  async function play(action: Action | {kind: 'next'; round: number}) {
    if (missed) see(finished);
    await submit(action);
  }
  return {root, missed, play,
    /** True until the match first changes in this round: the time to mention the last result. */
    opening: first.current.position === position,
    async startNext() {
      if (canAct) await play({kind: 'next', round});
      // Offline or after a failed request the button is still there, also when it was pressed in the dialog.
      requestAnimationFrame(() => {if (!document.activeElement || document.activeElement === document.body) root.current?.querySelector<HTMLElement>('.round-next')?.focus({preventScroll: true});});
    }};
}
