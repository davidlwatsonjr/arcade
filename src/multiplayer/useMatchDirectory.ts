import {useEffect, useState} from 'react';
import type {User} from 'firebase/auth';
import {hasMatchIdentity, requestMatches, type Match} from './client';
import {titles} from './games';

type Directory = {account: string | null; matches?: Match[]; error: boolean; removed: string[]; read: Record<string, number>};

// A list request that started before an update was marked read can still return it as unread.
export function withoutRead(match: Match, read: Record<string, number>): Match {
  const through = read[match.id];
  if (through === undefined || !match.notifications?.some(event => event.revision <= through)) return match;
  return {...match, notifications: match.notifications.filter(event => event.revision > through)};
}

// One all-game list for the lobby and sidebar; the live board's detail request remains independent.
export function useMatchDirectory(user: User | null, enabled: boolean, open: boolean) {
  const account = user?.uid ?? null;
  const [state, setState] = useState<Directory>({account, error: false, removed: [], read: {}});
  const current: Directory = state.account === account ? state : {account, error: false, removed: [], read: {}};
  useEffect(() => {
    if (!enabled || (!open && !hasMatchIdentity(user))) return;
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
        setState(previous => {
          const removed = previous.account === account ? previous.removed : [];
          const read = previous.account === account ? previous.read : {};
          return {account, removed, read, error: false,
            matches: list.filter(match => Object.hasOwn(titles, match.game) && !removed.includes(match.id)).map(match=>{
              const known=previous.account===account?previous.matches?.find(item=>item.id===match.id):undefined;
              return withoutRead(known&&known.revision>match.revision?known:match,read);
            })};
        });
      } catch {
        if (!active.signal.aborted) setState(previous => ({
          ...(previous.account === account ? previous : {account, removed: [], read: {}}), error: true,
        }));
      } finally {
        if (!active.signal.aborted) timer = setTimeout(refresh, open ? 8000 : 20000);
      }
    }
    void refresh();
    document.addEventListener('visibilitychange', refresh);
    return () => {
      controller?.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled, open, account, user]);

  return {
    matches: current.matches, error: current.error,
    update: (match:Match) => setState(previous => previous.account !== account ? previous : ({
      ...previous, matches: previous.matches?.map(item=>item.id===match.id&&item.revision<=match.revision?withoutRead(match,previous.read):item),
    })),
    /** Marks every listed update read. Resolves to the number of matches that could not be updated. */
    markRead: async (targets: readonly Match[]) => {
      const pending = targets.flatMap(match => match.notifications?.length
        ? [{id: match.id, through: Math.max(...match.notifications.map(event => event.revision))}] : []);
      const results = await Promise.allSettled(pending.map(({id, through}) => requestMatches(user, '/' + id, {type: 'markRead', through})));
      const done = pending.filter((_, index) => results[index].status === 'fulfilled');
      setState(previous => {
        if (previous.account !== account) return previous;
        const read = {...previous.read};
        for (const {id, through} of done) read[id] = Math.max(through, read[id] ?? -1);
        return {...previous, read, matches: previous.matches?.map(match => withoutRead(match, read))};
      });
      return pending.length - done.length;
    },
    remove: (id: string) => setState(previous => previous.account !== account ? previous : ({
      ...previous, removed: [...previous.removed, id], matches: previous.matches?.filter(match => match.id !== id),
    })),
  };
}
export type MatchDirectory = ReturnType<typeof useMatchDirectory>;
