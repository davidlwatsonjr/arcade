import { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import type { Game } from '../lobby/organize';
import { DisclosureChevron } from '../components/DisclosureChevron';
import { UnreadDot } from '../components/UnreadDot';
import { MatchGameIcon } from './MatchGameIcon';
import { requestMatches, type Match, type MatchNotification } from './client';
import {titles} from './games';

const messages: Record<MatchNotification['type'], string> = {
  joined: 'joined your match',
  moved: 'made a move',
  finished: 'played the final move',
  resigned: 'resigned',
  rematch: 'started a rematch',
  'seat-invited': 'reserved a guest seat',
  'seat-rejoined': 'joined the re-invited seat',
};

export function MatchNotifications({ games, matches, online=true, onOpen, onRead }: {
  games: readonly Game[];
  matches: readonly Match[];
  online?: boolean;
  onOpen?: (match:Match) => void;
  onRead: (matches: readonly Match[]) => Promise<number>;
}) {
  const [pending, setPending] = useState<readonly string[]>([]);
  const [result, setResult] = useState<{ text: string; failed: boolean }>();
  const root = useRef<HTMLDivElement>(null);
  // The server tracks one read position per match, so each match gets one entry with its latest update.
  const updates = matches.flatMap(match => {
    const events = match.notifications ?? [];
    const latest = events.at(-1);
    return latest ? [{ match, latest, count: events.length }] : [];
  }).sort((a, b) => b.latest.at - a.latest.at);
  const unread = updates.reduce((total, update) => total + update.count, 0);

  async function markRead(targets: readonly Match[]) {
    if (!online || pending.length) return;
    setPending(targets.map(match => match.id));
    setResult(undefined);
    const failures = await onRead(targets);
    setPending([]);
    setResult(failures
      ? { text: failures === targets.length ? 'Couldn’t mark as read. Try again.' : 'Some updates couldn’t be marked as read. Try again.', failed: true }
      : { text: 'Marked as read.', failed: false });
  }
  // The pressed button leaves with its entry; keep keyboard focus inside the dialog.
  // This runs once the entry is gone, however long that render takes.
  useEffect(() => {
    if (!result || document.activeElement !== document.body) return;
    (root.current?.querySelector('summary') ?? root.current?.closest('[role=dialog]')?.querySelector('h2'))?.focus();
  }, [result]);

  return <div ref={root} className="match-notifications">
    {updates.length > 0 && <details open>
      <summary className="match-section-title">Match updates ({unread} unread)<UnreadDot/><DisclosureChevron/></summary>
      <ul className="match-list-rows">
        {updates.map(({ match, latest, count }) => {
          const opponent = match.names[match.seat === 1 ? 1 : 0];
          return <li key={match.id}>
            <a className="match-list-card" href={online?'/games/' + match.game + '/#match=' + match.id:undefined} role="link" aria-disabled={!online||undefined} onClick={event=>{
              if(onOpen&&online&&event.button===0&&!event.metaKey&&!event.ctrlKey&&!event.shiftKey&&!event.altKey){event.preventDefault();onOpen(match);}
            }}>
              <MatchGameIcon games={games} slug={match.game}/>
              <span className="match-list-text">
                <span className="match-list-card-title">{titles[match.game]}<UnreadDot/></span>
                <span className="match-list-detail">{opponent} {messages[latest.type]}</span>
                {count > 1 && <span className="match-list-meta">+{count - 1} earlier {count === 2 ? 'update' : 'updates'}</span>}
              </span>
            </a>
            <div className="match-list-actions">
              <button type="button" className="match-read" disabled={!online} aria-busy={pending.includes(match.id) || undefined}
                aria-label={'Mark read: ' + titles[match.game] + (opponent ? ' with ' + opponent : '')}
                title={!online?'Offline — reconnect to mark updates read':undefined} onClick={() => void markRead([match])}>Mark read</button>
            </div>
          </li>;
        })}
      </ul>
      {updates.length > 1 && <button type="button" className="match-read match-read-all" disabled={!online} aria-busy={pending.length > 0 || undefined}
        title={!online?'Offline — reconnect to mark updates read':undefined} onClick={() => void markRead(updates.map(update => update.match))}>Mark all read</button>}
    </details>}
    <p role="status" className={result?.failed ? 'match-read-error' : 'sr-only'}>{result?.text}</p>
  </div>;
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
