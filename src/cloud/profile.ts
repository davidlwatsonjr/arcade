import { earlySpadeLeadsKey } from '../games/spades/settings';
import { solitaireHintsKey } from '../games/solitaire/settings';
import { playTimeKey } from '../stats/playTime';
import { statsKey } from '../lobby/playStats';
import { accountKey, saveChanged } from './local';
import { dailyProgressKey, mergeDailyProgress } from '../daily/progress';
import {normalizeSectionOrder,type SectionId} from '../lobby/sectionOrder';

export const profileKey = 'profile-preferences';
export const accessibilityKey = 'arcade:accessibility:v2';
export const overridesKey = 'arcade:game-overrides:v1';
export const pinsKey = 'arcade:lobby:pins';
export const lobbySectionsKey = 'arcade:lobby:sections';
export const lobbySectionOrderKey = 'arcade:lobby:section-order';
export const lastMultiplayerGameKey = 'arcade:lobby:last-multiplayer-game';
const bestKey = 'arcade:snake:best';
const preferenceKeys = [
  dailyProgressKey, accessibilityKey, overridesKey, pinsKey, lobbySectionsKey, lobbySectionOrderKey, lastMultiplayerGameKey, 'arcade:lobby:layout', 'arcade:lobby:order',
  'arcade.tictactoe.difficulty.v1', 'arcade:ultimate-ttt:level', 'arcade:checkers:level', 'arcade:chess:level', 'arcade:uno:level', 'arcade:connectfour:level', 'arcade:reversi:level', 'arcade:gin-rummy:order', 'arcade:snake:speed',
  'arcade:sudoku:check', 'arcade:sum-logic:auto', 'arcade:sum-logic:challenge', earlySpadeLeadsKey, solitaireHintsKey,
];
const countKeys = [
  playTimeKey, statsKey, 'arcade.tictactoe.scores.v1', 'arcade:connectfour:record', 'arcade:ultimate-ttt:record',
];
type Counts = Record<string, number>;
type DeviceStats = Record<string, Counts>;
type Settings = Record<string, unknown>;
export type Profile = { settings: Settings; devices: Record<string, DeviceStats>; best: number };
const migrationKey = 'arcade:profile-migrated';
const deviceKey = 'arcade:profile-device';
const equal = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const record = (value: unknown): Settings =>
  value !== null && typeof value === 'object' && !Array.isArray(value) ? value as Settings : {};
const entries = <T>(keys: string[], get: (key: string) => T) =>
  Object.fromEntries(keys.map(key => [key, get(key)]));
const keysOf = (...objects: Settings[]) => [...new Set(objects.flatMap(Object.keys))].sort();
const number = (value: unknown) =>
  typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0;
const add = (a: number, b: number) => Math.min(Number.MAX_SAFE_INTEGER, a + b);
const counts = (value: unknown): Counts => {
  const fields = record(value);
  return entries(keysOf(fields), key => number(fields[key]));
};

export function readProfile(json: string | null): Profile {
  if (!json) return { settings: {}, devices: {}, best: 0 };
  const profile = record(JSON.parse(json));
  const settings = record(profile.settings);
  const devices = record(profile.devices);
  return {
    settings: entries(keysOf(settings).filter(key => preferenceKeys.includes(key)), key => settings[key]),
    devices: entries(keysOf(devices).filter(id => /^[\da-f-]{36}$/i.test(id)), id => {
      const stats = record(devices[id]);
      return entries(keysOf(stats).filter(key => countKeys.includes(key)), key => counts(stats[key]));
    }),
    best: number(profile.best),
  };
}

function deviceId() {
  const saved = localStorage.getItem(deviceKey);
  if (saved) return saved;
  const id = crypto.randomUUID();
  localStorage.setItem(deviceKey, id);
  return id;
}

function parseLocal(key: string): unknown {
  try { return JSON.parse(localStorage.getItem(key) ?? 'null'); }
  catch { return null; }
}

export function initializeProfile(uid: string) {
  const location = accountKey(uid, profileKey);
  if (localStorage.getItem(location) !== null) return;
  const previouslyImported = localStorage.getItem(migrationKey);
  if (previouslyImported && previouslyImported !== uid) return;
  const settings = entries(preferenceKeys, parseLocal);
  for (const key of preferenceKeys) if (settings[key] === null) delete settings[key];
  if (!Object.hasOwn(settings, accessibilityKey) && parseLocal('arcade:accessible-colors') === true) {
    settings[accessibilityKey] = { palette: 'friendly' };
  }
  const stats = entries(countKeys.filter(key => parseLocal(key) !== null), key => counts(parseLocal(key)));
  const devices = Object.values(stats).some(value => Object.keys(value).length) ? { [deviceId()]: stats } : {};
  const profile = { settings, devices, best: number(parseLocal(bestKey)) };
  localStorage.setItem(location, JSON.stringify(profile));
  localStorage.setItem(accountKey(uid, profileKey + ':initial'), JSON.stringify(settings));
  localStorage.setItem(migrationKey, uid);
}

export function mergeProfile(local: Profile, remote: Profile, baseline: Settings, firstSync: boolean): Profile {
  function mergeSetting(key: string, left: unknown, right: unknown, previous: unknown): unknown {
    if (key === dailyProgressKey) return mergeDailyProgress(left, right);
    if (left === undefined) return right;
    if (right === undefined) return left;
    if (key === pinsKey && Array.isArray(left) && Array.isArray(right)) {
      const before = Array.isArray(previous) ? previous : [];
      const added = firstSync ? left : left.filter(pin => !before.includes(pin));
      const removed = before.filter(pin => !left.includes(pin));
      return [...new Set([...right.filter(pin => !removed.includes(pin)), ...added])].sort();
    }
    if (left !== null && right !== null && typeof left === 'object' && typeof right === 'object' &&
        !Array.isArray(left) && !Array.isArray(right)) {
      const a = record(left), b = record(right), old = record(previous);
      return entries(keysOf(a, b), field => mergeSetting(field, a[field], b[field], old[field]));
    }
    return equal(left, previous) ? right : left;
  }
  return {
    settings: entries(keysOf(local.settings, remote.settings), key =>
      mergeSetting(key, local.settings[key], remote.settings[key], baseline[key])),
    devices: entries(keysOf(local.devices, remote.devices), id => {
      const left = local.devices[id] ?? {}, right = remote.devices[id] ?? {};
      return entries(keysOf(left, right), key => {
        const a = left[key] ?? {}, b = right[key] ?? {};
        return entries(keysOf(a, b), stat => Math.max(a[stat] ?? 0, b[stat] ?? 0));
      });
    }),
    best: Math.max(local.best, remote.best),
  };
}

// Keep the latest explicit section order outside the shared profile document as
// well. An older tab can rewrite that document without the newly added key.
export type SectionOrderState={order:SectionId[];pending:string|null};
export function readSectionOrderState(uid:string):SectionOrderState|null {
  try {
    const value=JSON.parse(localStorage.getItem(accountKey(uid,lobbySectionOrderKey))??'null');
    if(!value||!Array.isArray(value.order))return null;
    return {order:normalizeSectionOrder(value.order),pending:typeof value.pending==='string'?value.pending:null};
  } catch {return null;}
}

export function rememberSectionOrder(uid:string,value:unknown,pending:string|null):boolean {
  const key=accountKey(uid,lobbySectionOrderKey);
  const next=JSON.stringify({order:normalizeSectionOrder(value),pending});
  if(localStorage.getItem(key)===next)return false;
  localStorage.setItem(key,next);
  return true;
}

export const profileChanged = 'arcade:profile-changed';
let activeAccount: string | null = null;
export function setProfileAccount(uid: string | null) {
  activeAccount = uid;
  if (uid) initializeProfile(uid);
}

export function readProfileSetting(key: string, uid = activeAccount): string | null {
  if (!uid) return localStorage.getItem(key);
  const profile = readProfile(localStorage.getItem(accountKey(uid, profileKey)));
  if (key === lobbySectionOrderKey) {
    const state=readSectionOrderState(uid);
    if(state)return JSON.stringify(state.order);
  }
  if (key === bestKey) return JSON.stringify(profile.best);
  if (countKeys.includes(key)) {
    const total: Counts = Object.create(null);
    for (const stats of Object.values(profile.devices)) {
      for (const [field, value] of Object.entries(stats[key] ?? {})) {
        total[field] = add(total[field] ?? 0, value);
      }
    }
    return Object.keys(total).length ? JSON.stringify(total) : null;
  }
  return JSON.stringify(profile.settings[key]) ?? null;
}

export function writeProfileSetting<T>(key: string, update: T | ((value: T) => T), fallback: T, uid = activeAccount) {
  const raw = readProfileSetting(key, uid);
  let previous = fallback;
  try {
    if (raw !== null) {
      const parsed = JSON.parse(raw);
      previous = fallback && typeof fallback === 'object' && !Array.isArray(fallback) ?
        { ...fallback, ...parsed } : parsed;
    }
  } catch {}
  const next = typeof update === 'function' ? (update as (value: T) => T)(previous) : update;
  if (equal(next, previous)) return;
  if (!uid) {
    localStorage.setItem(key, JSON.stringify(next));
  } else {
    const location = accountKey(uid, profileKey);
    const profile = readProfile(localStorage.getItem(location));
    if (key === bestKey) {
      profile.best = Math.max(profile.best, number(next));
    } else if (countKeys.includes(key)) {
      const id = deviceId();
      const stats = profile.devices[id] ??= {};
      const current = stats[key] ??= {};
      const before = counts(previous), after = counts(next);
      for (const field of Object.keys(after)) {
        current[field] = add(current[field] ?? 0, Math.max(0, after[field] - (before[field] ?? 0)));
      }
    } else if (preferenceKeys.includes(key)) {
      if(key===lobbySectionOrderKey)rememberSectionOrder(uid,next,crypto.randomUUID());
      profile.settings[key] = next;
    } else return;
    localStorage.setItem(location, JSON.stringify(profile));
    window.dispatchEvent(new Event(saveChanged));
  }
  window.dispatchEvent(new Event(profileChanged));
}

export function subscribeProfile(update: () => void) {
  window.addEventListener(profileChanged, update);
  window.addEventListener('storage', update);
  return () => {
    window.removeEventListener(profileChanged, update);
    window.removeEventListener('storage', update);
  };
}
