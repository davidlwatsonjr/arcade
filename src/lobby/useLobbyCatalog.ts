import {useCallback, useState, useSyncExternalStore} from 'react';
import {gameStorageKey, saveChanged, saveRestored} from '../cloud/local';
import {pinsKey,lobbySectionsKey,lastMultiplayerGameKey} from '../cloud/profile';
import {useProfileState} from '../hooks/useProfileState';
import {multiplayerGames} from '../multiplayer/games';
import {organize, togglePin, type Game, type Layout, type Order} from './organize';
import {inProgressSlugs} from './progress';
import {readPlayCounts, statsKey} from './playStats';
import {matchesGame} from './tags';

function subscribeProgress(refresh: () => void) {
  const events = ['storage', 'pageshow', saveChanged, saveRestored];
  events.forEach(event => window.addEventListener(event, refresh));
  return () => events.forEach(event => window.removeEventListener(event, refresh));
}

// Both the lobby and the drawer use this account-scoped projection of the catalog.
export function useLobbyCatalog(games: Game[], account: string | null, visible: boolean) {
  const [filter, setFilter] = useState('All');
  const [query, setQuery] = useState('');
  const [layout, setLayout] = useProfileState<Layout>('arcade:lobby:layout', 'grid', account);
  const [order, setOrder] = useProfileState<Order>('arcade:lobby:order', 'alphabetical', account);
  const [sectionOpen, setSectionOpen] = useProfileState<Record<string,boolean>>(lobbySectionsKey, {}, account);
  const [lastMultiplayerGame, setLastMultiplayerGame] = useProfileState(lastMultiplayerGameKey, 'tic-tac-toe', account);
  const [savedCounts] = useProfileState(statsKey, {}, account);
  const [pins, setPins] = useProfileState<string[]>(pinsKey, [], account);
  const readProgress = useCallback(() => visible ? inProgressSlugs({
    getItem: key => localStorage.getItem(gameStorageKey(account, key)),
  }, games.map(game => game.slug)).join(' ') : '', [account, games, visible]);
  // A stable scalar snapshot avoids re-rendering on clock-only save changes.
  const progress = useSyncExternalStore(subscribeProgress, readProgress).split(' ');
  const counts = readPlayCounts({getItem: () => JSON.stringify(savedCounts)});
  const groups = organize(games, pins, order, progress, counts).map(group => group.title !== 'All Games' ? group : {
    ...group,
    games: group.games.filter(game => {
      const multiplayer = multiplayerGames.has(game.slug);
      return (filter === 'All' || (filter === 'Multiplayer' ? multiplayer : game.category === filter))
        && matchesGame(game, query, multiplayer);
    }),
  });
  const filters = ['All', ...Array.from(new Set(games.map(game => game.category))).sort(), 'Multiplayer'];
  return {games, groups, pins, pin: (slug: string) => setPins(old => togglePin(old, slug)),
    filter, setFilter, filters, query, setQuery, layout, setLayout, order, setOrder, sectionOpen, setSectionOpen, lastMultiplayerGame, setLastMultiplayerGame};
}
export type LobbyCatalog = ReturnType<typeof useLobbyCatalog>;
