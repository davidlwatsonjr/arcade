import { afterEach, describe, expect, it, vi } from 'vitest';
import { cloudSaves, readSave, saveStorageKey } from './saves';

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

  it('blocks incompatible restores and refuses oversized backups before sending', () => {
    const key = saveStorageKey('spades')!;
    expect(() => readSave({ schemaVersion: 1, storageKey: 'other', json: '{}' }, key))
      .toThrow('incompatible');
    const api = cloudSaves('https://example.com', async () => 'test-token');
    expect(() => api.put('spades', 0, key, JSON.stringify('é'.repeat(33_000))))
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
