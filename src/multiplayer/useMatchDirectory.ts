import {useEffect, useState} from 'react';
import type {User} from 'firebase/auth';
import {hasMatchIdentity, requestMatches, titles, type Match} from './client';

type Directory = {account: string | null; matches?: Match[]; error: boolean; removed: string[]};

// One all-game list for the lobby and sidebar; the live board's detail request remains independent.
export function useMatchDirectory(user: User | null, enabled: boolean, open: boolean) {
  const account = user?.uid ?? null;
  const [state, setState] = useState<Directory>({account, error: false, removed: []});
  const current: Directory = state.account === account ? state : {account, error: false, removed: []};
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
          return {account, removed, error: false,
            matches: list.filter(match => Object.hasOwn(titles, match.game) && !removed.includes(match.id)).map(match=>{
              const known=previous.account===account?previous.matches?.find(item=>item.id===match.id):undefined;
              return known&&known.revision>match.revision?known:match;
            })};
        });
      } catch {
        if (!active.signal.aborted) setState(previous => ({
          ...(previous.account === account ? previous : {account, removed: []}), error: true,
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
      ...previous, matches: previous.matches?.map(item=>item.id===match.id&&item.revision<=match.revision?match:item),
    })),
    remove: (id: string) => setState(previous => previous.account !== account ? previous : ({
      ...previous, removed: [...previous.removed, id], matches: previous.matches?.filter(match => match.id !== id),
    })),
  };
}
export type MatchDirectory = ReturnType<typeof useMatchDirectory>;
