import { describe, expect, it } from 'vitest';
import { saveAction } from './reconcile';
import { gameStorageKey } from './local';

describe('automatic cloud saves', () => {
  const missing = { revision: 0, json: null };
  const original = { revision: 1, json: '{"turn":1}' };
  const remote = { revision: 2, json: '{"turn":2}' };

  it('resumes cloud games and uploads changes against the last synchronized copy', () => {
    expect(saveAction(null, missing, remote)).toBe('download');
    expect(saveAction(original.json, original, remote)).toBe('download');
    expect(saveAction(remote.json, original, original)).toBe('upload');
    expect(saveAction(remote.json, missing, missing)).toBe('upload');
  });

  it('preserves divergent progress and recognizes a retried write that already succeeded', () => {
    expect(saveAction('{"turn":3}', original, remote)).toBe('conflict');
    expect(saveAction(original.json, missing, remote)).toBe('conflict');
    expect(saveAction(remote.json, original, remote)).toBe('current');
  });

  it('keeps account game progress separate from guest progress and per-device settings', () => {
    const key = 'arcade.spades.match.v1';
    expect(gameStorageKey(null, key)).toBe(key);
    expect(gameStorageKey('a', key)).not.toBe(key);
    expect(gameStorageKey('a', key)).not.toBe(gameStorageKey('b', key));
    expect(gameStorageKey('a', 'arcade:spades:early-leads')).toBe('arcade:spades:early-leads');
  });
});
