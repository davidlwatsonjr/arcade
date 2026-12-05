import { useCallback, useContext, useMemo, useRef, useSyncExternalStore } from 'react';
import { SaveAccount } from '../cloud/local';
import { readProfileSetting, subscribeProfile, writeProfileSetting } from '../cloud/profile';

export function useProfileState<T>(key: string, initial: T, account?: string | null) {
  const fallback = useRef(initial).current;
  const context = useContext(SaveAccount);
  const uid = account === undefined ? context : account;
  const raw = useSyncExternalStore(subscribeProfile, () => readProfileSetting(key, uid));
  const value = useMemo((): T => {
    try {
      if (raw === null) return fallback;
      const parsed = JSON.parse(raw) as T;
      if (fallback && typeof fallback === 'object' && !Array.isArray(fallback)) {
        return { ...fallback, ...parsed };
      }
      return parsed;
    } catch { return fallback; }
  }, [raw, fallback]);
  const setValue = useCallback((update: T | ((current: T) => T)) => {
    try { writeProfileSetting(key, update, fallback, uid); }
    catch (error) { console.warn('Unable to save Arcade profile settings', error); }
  }, [key, fallback, uid]);
  return [value, setValue] as const;
}
