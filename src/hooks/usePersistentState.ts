import { onlyClockChanged } from '../cloud/live';
import { useContext, useEffect, useRef, useState } from 'react';
import { gameStorageKey, SaveAccount, SaveAccountPending, saveChanged } from '../cloud/local';

export function usePersistentState<T>(key: string, initial: T | (() => T)) {
  const pending=useContext(SaveAccountPending);
  const storageKey = gameStorageKey(useContext(SaveAccount), key);
  const [value, setValue] = useState<T>(() => {
    const fallback = () => typeof initial === 'function' ? (initial as () => T)() : initial;
    try {
      const saved = window.localStorage.getItem(storageKey);
      return saved === null ? fallback() : JSON.parse(saved) as T;
    } catch {
      return fallback();
    }
  });
  const initialValue = useRef(value);
  const last = useRef(value);
  // A fast reload must not discard a valid move waiting for the passive effect.
  // All state transitions also commit synchronously to the active local save.
  const updateValue: typeof setValue = update => {
    setValue(previous => {
      const next = typeof update === 'function' ? (update as (current:T)=>T)(previous) : update;
      if (!pending) {
        try {
          const json = JSON.stringify(next);
          if (localStorage.getItem(storageKey)!==json) {
            localStorage.setItem(storageKey,json);
            window.dispatchEvent(new Event(saveChanged));
          }
        } catch (error) { console.warn('Unable to save arcade progress',error); }
      }
      return next;
    });
  };
  useEffect(() => {
    if(pending)return;
    try {
      const previous = last.current;
      last.current = value;
      if (storageKey !== key && value === initialValue.current) return;
      const json = JSON.stringify(value);
      if (localStorage.getItem(storageKey) === json) return;
      if (storageKey !== key &&
          onlyClockChanged(key, JSON.stringify(previous), json)) return;
      localStorage.setItem(storageKey, json);
      window.dispatchEvent(new Event(saveChanged));
    }
    catch (error) { console.warn('Unable to save arcade progress', error); }
  }, [key, storageKey, value, pending]);
  return [value, updateValue] as const;
}
