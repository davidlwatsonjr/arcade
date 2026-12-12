import { useEffect, useState } from 'react';
import type { User } from 'firebase/auth';
import { requestMatches, status, titles, type Match } from './client';
import './pilot.css';

const groups = ['Your turn', 'Waiting', 'Finished'] as const;

function group(match: Match) {
  if (match.outcome !== null) return 'Finished';
  return status(match) === 'Your turn' ? 'Your turn' : 'Waiting';
}

export default function LobbyMatches({ user }: { user: User | null }) {
  const [open, setOpen] = useState(false);
  const [matches, setMatches] = useState<Match[]>();
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!open) return;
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
        setMatches(list.filter(match => Object.hasOwn(titles, match.game)).sort((a, b) => b.updated - a.updated));
        setError(false);
      } catch {
        if (!active.signal.aborted) setError(true);
      } finally {
        if (!active.signal.aborted) timer = setTimeout(refresh, 8000);
      }
    }

    void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller?.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [open, user]);

  return (
    <section className="lobby-matches" aria-label="Online multiplayer">
      <button className="access-settings" type="button" aria-expanded={open} aria-controls="lobby-matches"
        onClick={() => setOpen(value => !value)}>
        Multiplayer matches
      </button>
      <div id="lobby-matches" hidden={!open}>
        {error && <p role="status">Couldn’t load multiplayer matches. Retrying…</p>}
        {!matches && !error && <p role="status">Loading matches…</p>}
        {matches?.length === 0 && !error && <p>
          Start a match with Play a friend in <a href="/games/tic-tac-toe/">Tic-Tac-Toe</a> or{' '}
          <a href="/games/connect-four/">Connect Four</a>.
        </p>}
        {matches && groups.map(label => {
          const entries = matches.filter(match => group(match) === label);
          if (!entries.length) return null;
          return <section key={label}>
            <h2>{label}</h2>
            <ul>{entries.map(match => <li key={match.id}>
              <a href={'/games/' + match.game + '/#match=' + match.id}>
                {titles[match.game]} · {match.names.join(' vs ')} · {status(match)}
              </a>
            </li>)}</ul>
          </section>;
        })}
      </div>
    </section>
  );
}
