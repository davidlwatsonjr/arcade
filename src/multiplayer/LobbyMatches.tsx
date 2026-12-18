import { needsMove } from './matchPresentation';
import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { hasMatchIdentity, requestMatches, titles, type Match } from './client';
import './pilot.css';

import { MatchList } from './MatchList';
import { MatchNotifications } from './MatchNotifications';

export default function LobbyMatches({ user }: { user: User | null }) {
  const [open, setOpen] = useState(location.hash==='#multiplayer-matches');
  useEffect(()=>{const show=()=>setOpen(true);window.addEventListener('arcade:open-matches',show);if(location.hash==='#multiplayer-matches')requestAnimationFrame(()=>document.getElementById('multiplayer-matches')?.scrollIntoView());return()=>window.removeEventListener('arcade:open-matches',show)},[]);
  const [matches, setMatches] = useState<Match[]>();
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open && !hasMatchIdentity(user)) return;
    let controller: AbortController | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;

    async function refresh() {
      clearTimeout(timer);
      controller?.abort();
      if (document.hidden) return;
      const active = new AbortController();
      controller = active;
      try {
        const signal = AbortSignal.any([active.signal, AbortSignal.timeout(10000)]);
        const list: Match[] = await requestMatches(user, '', undefined, undefined, signal);
        if (active.signal.aborted) return;
        setMatches(list.filter(match => Object.hasOwn(titles, match.game)));
        setError(false);
      } catch {
        if (!active.signal.aborted) setError(true);
      } finally {
        if (!active.signal.aborted) timer = setTimeout(refresh, open ? 8000 : 20000);
      }
    }

    void refresh();
    document.addEventListener('visibilitychange', refresh);
    const unread = matches?.reduce((count, match) => count + (match.notifications?.length ?? 0), 0) ?? 0;
  const yourTurn = matches?.filter(needsMove).length ?? 0;

  return () => {
      controller?.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [open, user]);

  const unread = matches?.reduce((count, match) => count + (match.notifications?.length ?? 0), 0) ?? 0;
  const yourTurn = matches?.filter(needsMove).length ?? 0;

  return (
    <section id="multiplayer-matches" className="lobby-matches" aria-label="Online multiplayer">
      <button className="access-settings" type="button" aria-expanded={open} aria-controls="lobby-matches"
        onClick={() => setOpen(value => !value)}>
        Multiplayer matches
        {yourTurn > 0 && <span className="lobby-match-count"> · {yourTurn} your turn</span>}
        {unread > 0 && <span className="lobby-match-count"> · {unread} unread</span>}
      </button>
      <div id="lobby-matches" hidden={!open}>
        {error && <p role="status">Couldn’t load multiplayer matches. Retrying…</p>}
        {!matches && !error && <p role="status">Loading matches…</p>}
        {matches?.length === 0 && !error && <p>
          Start a match with Play a friend in <a href="/games/tic-tac-toe/">Tic-Tac-Toe</a>,{' '}
          <a href="/games/connect-four/">Connect Four</a>, <a href="/games/reversi/">Reversi</a>, <a href="/games/hangman/">Hangman</a>, or <a href="/games/rock-paper-scissors/">Rock, Paper, Scissors</a>.
        </p>}
        {matches && <>
          <MatchNotifications matches={matches} />
          <MatchList matches={matches} user={user} />
        </>}
      </div>
    </section>
  );
}
