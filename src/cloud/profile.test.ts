import { describe, expect, it } from 'vitest';
import { accessibilityKey, mergeProfile, pinsKey, readProfile } from './profile';
import { statsKey } from '../lobby/playStats';
import { solitaireHintsKey } from '../games/solitaire/settings';

const phone = '00000000-0000-4000-8000-000000000001';
const desktop = '00000000-0000-4000-8000-000000000002';

describe('profile sync', () => {
  it('combines device counters idempotently and keeps the highest score', () => {
    const a = { settings: {}, devices: { [phone]: { [statsKey]: { chess: 4 } } }, best: 9 };
    const b = { settings: {}, devices: { [desktop]: { [statsKey]: { chess: 2 } } }, best: 21 };
    const result = mergeProfile(a, b, {}, true);
    expect(result.devices).toEqual({ ...a.devices, ...b.devices });
    expect(result.best).toBe(21);
    expect(mergeProfile(result, a, {}, false)).toEqual(result);
    expect(readProfile(JSON.stringify(result))).toEqual(result);
  });

  it('keeps separate preference changes and preserves pin additions and removals', () => {
    const previous = { [pinsKey]: ['chess'], [accessibilityKey]: { contrast: false, largeText: false } };
    const local = { settings: { [pinsKey]: [], [accessibilityKey]: { contrast: true, largeText: false } }, devices: {}, best: 0 };
    const remote = { settings: { [pinsKey]: ['chess', 'spades'], [accessibilityKey]: { contrast: false, largeText: true } }, devices: {}, best: 0 };
    expect(mergeProfile(local, remote, previous, false).settings).toEqual({
      [pinsKey]: ['spades'], [accessibilityKey]: { contrast: true, largeText: true },
    });
  });

  it('keeps existing account settings while bringing in local-only settings and pins', () => {
    const layout = 'arcade:lobby:layout';
    const local = { settings: { [layout]: 'list', [pinsKey]: ['chess'], [accessibilityKey]: { largeText: true } }, devices: {}, best: 0 };
    const remote = { settings: { [layout]: 'grid', [pinsKey]: ['spades'] }, devices: {}, best: 0 };
    expect(mergeProfile(local, remote, local.settings, true).settings).toEqual({
      [layout]: 'grid', [pinsKey]: ['chess', 'spades'], [accessibilityKey]: { largeText: true },
    });
  });
});

it('retains Solitaire hint preference in cloud profile state',()=>{
  const profile=readProfile(JSON.stringify({settings:{[solitaireHintsKey]:true},devices:{},best:0}));
  expect(profile.settings[solitaireHintsKey]).toBe(true);
});
