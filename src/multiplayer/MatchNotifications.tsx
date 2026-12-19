import { useEffect } from 'react';
import type { User } from 'firebase/auth';
import { requestMatches, titles, type Match, type MatchNotification } from './client';

const messages: Record<MatchNotification['type'], string> = {
  joined: 'joined your match',
  moved: 'made a move',
  finished: 'played the final move',
  resigned: 'resigned',
  rematch: 'started a rematch',
  'seat-invited': 'reserved a guest seat',
  'seat-rejoined': 'joined the re-invited seat',
};

export function MatchNotifications({ matches, online=true, onOpen }: { matches: readonly Match[]; online?:boolean; onOpen?:(match:Match)=>void }) {
  const updates = matches.flatMap(match => (match.notifications ?? []).map(event => ({ match, event })))
    .sort((a, b) => b.event.at - a.event.at);
  if (!updates.length) return null;
  return <details className="match-notifications">
    <summary>Match updates ({updates.length} unread)</summary>
    <ul>
      {updates.slice(0, 15).map(({ match, event }) => (
        <li key={match.id + ':' + event.revision}>
          <a href={online?'/games/' + match.game + '/#match=' + match.id:undefined} role="link" aria-disabled={!online||undefined} onClick={event=>{
            if(onOpen&&online&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onOpen(match);}
          }}>
            {titles[match.game]} · {match.names[match.seat === 1 ? 1 : 0]} {messages[event.type]}
          </a>
        </li>
      ))}
    </ul>
    {updates.length > 15 && <p>Showing the 15 newest updates. The match list shows all unread counts.</p>}
  </details>;
}

export function useReadNotifications(user: User | null, match: Match | undefined, online: boolean) {
  const id = match?.id;
  const through = match?.notifications?.at(-1)?.revision;

  useEffect(() => {
    if (!id || through === undefined || !online) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    async function acknowledge() {
      if (document.hidden || controller.signal.aborted) return;
      clearTimeout(timer);
      try {
        const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(10000)]);
        await requestMatches(user, '/' + id, { type: 'markRead', through }, undefined, signal);
      } catch {
        if (!controller.signal.aborted) timer = setTimeout(acknowledge, 4000);
      }
    }
    void acknowledge();
    document.addEventListener('visibilitychange', acknowledge);
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', acknowledge);
    };
  }, [id, through, online, user]);
}
