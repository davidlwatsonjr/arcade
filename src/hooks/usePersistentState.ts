import { useContext, useEffect, useRef, useState } from 'react';
import { gameStorageKey, SaveAccount, saveChanged } from '../cloud/local';

export function usePersistentState<T>(key: string, initial: T | (() => T)) {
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
  useEffect(() => {
    const sync=(event:Event)=>{
      const changed=(event as CustomEvent<{key?:string}>).detail?.key;
      if(changed!==key)return;
      try{const raw=window.localStorage.getItem(storageKey);if(raw!==null)setValue(current=>JSON.stringify(current)===raw?current:JSON.parse(raw) as T)}catch{}
    };
    window.addEventListener('arcade:setting-change',sync);
    return ()=>window.removeEventListener('arcade:setting-change',sync);
  },[key, storageKey]);
  useEffect(() => {
    try {
      if (storageKey !== key && value === initialValue.current) return;
      const json = JSON.stringify(value);
      if (localStorage.getItem(storageKey) === json) return;
      localStorage.setItem(storageKey, json);
      if (storageKey !== key) window.dispatchEvent(new Event(saveChanged));
    }
    catch (error) { console.warn('Unable to save arcade progress', error); }
  }, [key, storageKey, value]);
  return [value, setValue] as const;
}
