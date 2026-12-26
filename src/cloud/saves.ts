import { MAX_SAVE_BYTES } from '../../server/src/save-limits.mjs';

const gameKeys: Record<string, string> = {
  'word-tiles': 'arcade:word-tiles:v1',
  memory: 'arcade:memory:v1',
  hangman: 'arcade:hangman:v1',
  'rock-paper-scissors': 'arcade:rps:v1',
  snake: 'arcade:snake:checkpoint:v1',
  backgammon: 'arcade:backgammon:v1',
  battleship: 'arcade:battleship:v1',
  blackjack: 'arcade:blackjack:v1',
  checkers: 'arcade:checkers:v1',
  chess: 'arcade:chess:v1',
  'chinese-checkers': 'arcade:chinese-checkers:v1',
  'connect-four': 'arcade:connectfour:board',
  cribbage: 'arcade:cribbage:v1',
  dominoes: 'arcade:dominoes:v1',
  euchre: 'arcade:euchre:v1',
  farkle: 'arcade:farkle:v1',
  'freecell-solitaire': 'arcade:freecell:v1',
  'gin-rummy': 'arcade:gin-rummy:v1',
  'go-fish': 'arcade:go-fish:v1',
  hearts: 'arcade:hearts:v1',
  mancala: 'arcade:mancala:v1',
  reversi: 'arcade:reversi:v1',
  solitaire: 'arcade:solitaire:v1',
  spades: 'arcade.spades.match.v1',
  'spider-solitaire': 'arcade:spider:v1',
  sudoku: 'arcade:sudoku:v1',
  'sum-logic': 'arcade:sum-logic:v1',
  'tic-tac-toe': 'arcade.tictactoe.board.v1',
  tonk: 'arcade:tonk:v1',
  'ultimate-tic-tac-toe': 'arcade:ultimate-ttt:v1',
  uno: 'arcade:uno:v2',
  wordle: 'arcade:wordle:v1',
  yahtzee: 'arcade:yahtzee:v1',
};

export function saveStorageKey(slug: string) {
  return Object.hasOwn(gameKeys, slug) ? gameKeys[slug] : undefined;
}

const localKeys = new Set(Object.values(gameKeys));
export const isGameSave = (key: string) => localKeys.has(key);

export class SaveConflict extends Error {}
export class SaveMissing extends Error {}

export type SaveMetadata = { key: string; revision: number; updatedAt: string };

function serializeSave(storageKey: string, json: string) {
  // Storing JSON as a string also preserves game boards with nested arrays in Firestore.
  const value = { schemaVersion: 1, storageKey, json };
  JSON.parse(json);
  if (new TextEncoder().encode(JSON.stringify(value)).length > MAX_SAVE_BYTES) {
    throw new Error('This game save exceeds the cloud save size limit.');
  }
  return value;
}

export function readSave(value: unknown, storageKey: string): string {
  const save = value as { schemaVersion?: unknown; storageKey?: unknown; json?: unknown } | null;
  if (save?.schemaVersion !== 1 || save.storageKey !== storageKey || typeof save.json !== 'string') {
    throw new Error('This cloud save is incompatible with this version of the game.');
  }
  serializeSave(storageKey, save.json);
  return save.json;
}

export function cloudSaves(url: string, getToken: () => Promise<string>) {
  async function request<T>(path: string, method: 'GET' | 'PUT', body?: object): Promise<T> {
    const response = await fetch(new URL('/v1/saves' + path, url), {
      method,
      headers: {
        Authorization: 'Bearer ' + await getToken(),
        ...(body && { 'Content-Type': 'application/json' }),
      },
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(20_000),
    });
    if (response.status === 409) {
      throw new SaveConflict('This cloud save changed on another device. Refresh cloud saves and try again.');
    }
    if (response.status === 404 && method === 'GET' &&
        (await response.json().catch(() => null))?.error === 'save_not_found') {
      throw new SaveMissing();
    }
    if (!response.ok) {
      throw new Error('Cloud saves are temporarily unavailable. Your local games are still available.');
    }
    return response.json();
  }

  const get = (key: string) => request<SaveMetadata & { value: unknown }>('/' + key, 'GET');
  const put = (key: string, revision: number, storageKey: string, json: string) =>
    request<SaveMetadata>('/' + key, 'PUT', {
      baseRevision: revision,
      value: serializeSave(storageKey, json),
    });

  return {
    getEntry: get,
    putEntry: put,
    list: () => request<{ saves: SaveMetadata[] }>('', 'GET'),
    get: (slug: string) => get('game-' + slug),
    put: (slug: string, revision: number, storageKey: string, json: string) =>
      put('game-' + slug, revision, storageKey, json),
  };
}
