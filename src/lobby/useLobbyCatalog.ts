import {useCallback, useState, useSyncExternalStore} from 'react';
import {gameStorageKey, saveChanged, saveRestored} from '../cloud/local';
import {pinsKey,lobbySectionOrderKey,lastMultiplayerGameKey} from '../cloud/profile';
import {useProfileState} from '../hooks/useProfileState';
import {useLobbySections} from './useLobbySections';
import {defaultSectionOrder,normalizeSectionOrder,moveSection,orderGroups,type SectionId} from './sectionOrder';
import {multiplayerGames} from '../multiplayer/games';
import {organize, togglePin, type Game, type Layout} from './organize';
import {inProgressSlugs} from './progress';
import {statsKey} from './playStats';
import {playTimeKey} from '../stats/playTime';
import {readLobbySort, writeLobbySort, type GameSort} from '../stats/gameSort';
import {matchesGame} from './tags';
import {recentDay, recentGames, recentSectionTitle, subscribeRecentDay} from './recent';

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
  const [savedSort, setSavedSort] = useProfileState('arcade:lobby:order', 'alphabetical', account);
  const sort = readLobbySort(savedSort);
  const [sectionOpen, setSectionOpen] = useLobbySections(account);
  const [savedSectionOrder,setSavedSectionOrder]=useProfileState<unknown>(lobbySectionOrderKey,defaultSectionOrder,account);
  const sectionOrder=normalizeSectionOrder(savedSectionOrder);
  const [lastMultiplayerGame, setLastMultiplayerGame] = useProfileState(lastMultiplayerGameKey, 'tic-tac-toe', account);
  const [launches] = useProfileState<Record<string,number>>(statsKey, {}, account);
  const [time] = useProfileState<Record<string,number>>(playTimeKey, {}, account);
  const [pins, setPins] = useProfileState<string[]>(pinsKey, [], account);
  const [sumLogicChallenge] = useProfileState('arcade:sum-logic:challenge', false, account);
  const readProgress = useCallback(() => visible ? inProgressSlugs({
    getItem: key => localStorage.getItem(gameStorageKey(account, key)),
  }, games.map(game => game.slug), sumLogicChallenge).join(' ') : '', [account, games, visible, sumLogicChallenge]);
  // A stable scalar snapshot avoids re-rendering on clock-only save changes.
  const progress = useSyncExternalStore(subscribeProgress, readProgress).split(' ');
  const day=useSyncExternalStore(subscribeRecentDay,recentDay);
  const recent=recentGames(games,day);
  const groups = organize(games, pins, sort, progress, {launches, time}).map(group => group.title !== 'All Games' ? group : {
    ...group,
    games: group.games.filter(game => {
      const multiplayer = multiplayerGames.has(game.slug);
      return (filter === 'All' || (filter === 'Multiplayer' ? multiplayer : game.category === filter))
        && matchesGame(game, query, multiplayer);
    }),
  });
  if(recent.length)groups.push({title:recentSectionTitle,games:recent.map(({game})=>game)});
  const highlights=new Map(recent.map(({game,kind})=>[game.slug,kind]));
  const filters = ['All', ...Array.from(new Set(games.map(game => game.category))).sort(), 'Multiplayer'];
  return {games, groups:orderGroups(groups,sectionOrder), highlights, pins, pin: (slug: string) => setPins(old => togglePin(old, slug)),
    filter, setFilter, filters, query, setQuery, layout, setLayout, sort, setSort: (next:GameSort) => setSavedSort(writeLobbySort(next)), sectionOpen, setSectionOpen, sectionOrder, moveLobbySection:(id:SectionId,direction:-1|1)=>setSavedSectionOrder((old:unknown)=>moveSection(old,id,direction)), resetSectionOrder:()=>setSavedSectionOrder(defaultSectionOrder), lastMultiplayerGame, setLastMultiplayerGame};
}
export type LobbyCatalog = ReturnType<typeof useLobbyCatalog>;
