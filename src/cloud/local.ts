import { createContext } from 'react';
import { isGameSave } from './saves';

export const SaveAccount = createContext<string | null>(null);
export const SaveAccountPending = createContext(false);
export const SaveProfilePending = createContext(false);
export const saveChanged = 'arcade:save-changed';
export const saveRestored = 'arcade:save-restored';

export function accountKey(uid: string, key: string) {
  return 'arcade:account:' + encodeURIComponent(uid) + ':' + key;
}

export function gameStorageKey(uid: string | null, key: string) {
  return uid && isGameSave(key) ? accountKey(uid, key) : key;
}

export function rememberCloud(uid: string, key: string, save: CloudVersion) {
  localStorage.setItem(accountKey(uid, key) + ':cloud', JSON.stringify(save));
}

export type CloudVersion = { revision: number; json: string | null };

export function cloudVersion(uid: string, key: string): CloudVersion {
  const value = localStorage.getItem(accountKey(uid, key) + ':cloud');
  return value ? JSON.parse(value) : { revision: 0, json: null };
}

export const SaveBlocked = createContext(false);
