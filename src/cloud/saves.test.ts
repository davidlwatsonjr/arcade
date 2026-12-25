import { afterEach, describe, expect, it, vi } from 'vitest';
import { cloudSaves, readSave, saveStorageKey } from './saves';
import { spiderHistory } from './fixtures/spider-history';
import * as freecell from '../games/freecell/engine';
import * as sudoku from '../games/sudoku/engine';
import * as sumLogic from '../games/sum-logic/engine';

afterEach(() => vi.unstubAllGlobals());

describe('cloud saves', () => {
  it('round-trips a nested game board as JSON with its local storage version', async () => {
    const json = JSON.stringify([[0, 1], [1, 0]]);
    const key = saveStorageKey('connect-four')!;
    const fetch = vi.fn<typeof globalThis.fetch>(async (url, request) => {
      expect(String(url)).toBe('https://example.com/v1/saves/game-connect-four');
      expect(request?.headers).toMatchObject({ Authorization: 'Bearer test-token' });
      if (request?.method === 'PUT') {
        const body = JSON.parse(String(request.body));
        expect(body).toEqual({
          baseRevision: 3,
          value: { schemaVersion: 1, storageKey: key, json },
        });
      }
      return Response.json({ key: 'game-connect-four', revision: 4, value: {
        schemaVersion: 1, storageKey: key, json,
      } });
    });
    vi.stubGlobal('fetch', fetch);
    const api = cloudSaves('https://example.com', async () => 'test-token');
    expect((await api.put('connect-four', 3, key, json)).revision).toBe(4);
    expect(readSave((await api.get('connect-four')).value, key)).toBe(json);
  });

  it('round-trips all 150 undo positions in a long legal Spider game', async () => {
    const key = saveStorageKey('spider-solitaire')!;
    const state = spiderHistory();
    expect(state.undo).toHaveLength(150);
    const json = JSON.stringify(state);
    expect(new TextEncoder().encode(json).length).toBeGreaterThan(65_536);
    let value: unknown;
    vi.stubGlobal('fetch', vi.fn(async (_url, request) => {
      if (request.method === 'PUT') value = JSON.parse(request.body).value;
      return Response.json({ revision: 2, value });
    }));
    const api = cloudSaves('https://example.com', async () => 'test-token');
    expect((await api.put('spider-solitaire', 1, key, json)).revision).toBe(2);
    expect(readSave((await api.get('spider-solitaire')).value, key)).toBe(json);
  });

  it('also preserves full FreeCell, Sudoku and Sum Logic histories', async () => {
    let cards = freecell.fresh(0, () => 0.5);
    cards = freecell.move(cards, {kind:'tableau',index:0}, {kind:'free',index:0});
    for (let i = 0; i < 149; i++)
      cards = freecell.move(cards, {kind:'free',index:i%2}, {kind:'free',index:1-i%2});
    let puzzle = sudoku.fresh('Ridiculous', sudoku.blankStats(), '2026-12-25');
    const blanks = puzzle.puzzle.flatMap((n,i) => n === 0 ? [i] : []);
    for (const i of blanks) for (let n=1; n<=9; n++) puzzle = sudoku.enter(puzzle,i,n,true);
    for (let i=0; i<300; i++) puzzle = sudoku.enter(puzzle,blanks[0],1,true);
    let sums = sumLogic.fresh('Ridiculous',undefined,'2026-12-25');
    for (let i=0; i<300; i++) sums = sumLogic.mark(sums,0,i%2 ? 0 : -1);
    expect([cards.undo.length,puzzle.undo.length,sums.undo.length]).toEqual([150,300,300]);
    for (const [slug,state] of [['freecell-solitaire',cards],['sudoku',puzzle],['sum-logic',sums]] as const) {
      const key = saveStorageKey(slug)!;
      const json = JSON.stringify(state);
      vi.stubGlobal('fetch',vi.fn(async (_url,request) => Response.json({revision:1,value:JSON.parse(request.body).value})));
      const api = cloudSaves('https://example.com',async ()=>'test-token');
      expect((await api.put(slug,0,key,json)).revision).toBe(1);
    }
  });

  it('blocks incompatible restores and refuses oversized backups before sending', () => {
    const key = saveStorageKey('spades')!;
    expect(() => readSave({ schemaVersion: 1, storageKey: 'other', json: '{}' }, key))
      .toThrow('incompatible');
    const api = cloudSaves('https://example.com', async () => 'test-token');
    expect(() => api.put('spades', 0, key, JSON.stringify('é'.repeat(461_000))))
      .toThrow('size limit');
  });

  it('surfaces revision conflicts without retrying the backup', async () => {
    const fetch = vi.fn(async () => new Response(null, { status: 409 }));
    vi.stubGlobal('fetch', fetch);
    const api = cloudSaves('https://example.com', async () => 'test-token');
    await expect(api.put('spades', 2, saveStorageKey('spades')!, '{}'))
      .rejects.toThrow('changed on another device');
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
