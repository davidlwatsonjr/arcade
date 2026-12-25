export type SortCriterion = 'name' | 'category' | 'launches' | 'time';
export type SortDirection = 'asc' | 'desc';
export type GameSort = {criterion: SortCriterion; direction: SortDirection};
export type GameMetrics = {launches?: Record<string, number>; time?: Record<string, number>};

export const sortLabels = {
  name: 'Name', category: 'Category', launches: 'Launches', time: 'Time Played',
} satisfies Record<SortCriterion, string>;

export function defaultSort(criterion: SortCriterion): GameSort {
  return {criterion, direction: criterion === 'launches' || criterion === 'time' ? 'desc' : 'asc'};
}

// Keep the existing synchronized preference and its legacy values readable.
export function readLobbySort(value: unknown): GameSort {
  if (value === 'alphabetical') return defaultSort('name');
  if (value === 'category') return defaultSort('category');
  if (value === 'most-played') return defaultSort('launches');
  if (typeof value === 'string') {
    const match = /^(name|category|launches|time):(asc|desc)$/.exec(value);
    if (match) return {criterion: match[1] as SortCriterion, direction: match[2] as SortDirection};
  }
  return defaultSort('name');
}

export function writeLobbySort(sort: GameSort): string {
  if (sort.criterion === 'name' && sort.direction === 'asc') return 'alphabetical';
  if (sort.criterion === 'category' && sort.direction === 'asc') return 'category';
  if (sort.criterion === 'launches' && sort.direction === 'desc') return 'most-played';
  return sort.criterion + ':' + sort.direction;
}

export function metricValue(values: Record<string, number> | undefined, slug: string): number {
  const value = values?.[slug];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

/** Stable alphabetical ties keep equally played or unplayed games easy to find. */
export function sortGames<T extends {name: string; slug: string; category: string}>(
  games: readonly T[], sort: GameSort, metrics: GameMetrics = {},
): T[] {
  return [...games].sort((a,b) => {
    const byName = a.name.localeCompare(b.name);
    const primary = sort.criterion === 'name' ? byName
      : sort.criterion === 'category' ? a.category.localeCompare(b.category)
      : metricValue(metrics[sort.criterion], a.slug) - metricValue(metrics[sort.criterion], b.slug);
    return primary * (sort.direction === 'asc' ? 1 : -1) || byName || a.slug.localeCompare(b.slug);
  });
}
