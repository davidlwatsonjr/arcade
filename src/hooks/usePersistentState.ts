import { useEffect, useState } from 'react';

export function usePersistentState<T>(key: string, initial: T | (() => T)) {
  const [value, setValue] = useState<T>(() => {
    const fallback = () => typeof initial === 'function' ? (initial as () => T)() : initial;
    try {
      const saved = window.localStorage.getItem(key);
      return saved === null ? fallback() : JSON.parse(saved) as T;
    } catch {
      return fallback();
    }
  });
  useEffect(() => {
    const sync=(event:Event)=>{
      const changed=(event as CustomEvent<{key?:string}>).detail?.key;
      if(changed!==key)return;
      try{const raw=window.localStorage.getItem(key);if(raw!==null)setValue(current=>JSON.stringify(current)===raw?current:JSON.parse(raw) as T)}catch{}
    };
    window.addEventListener('arcade:setting-change',sync);
    return ()=>window.removeEventListener('arcade:setting-change',sync);
  },[key]);
  useEffect(() => {
    try { window.localStorage.setItem(key, JSON.stringify(value)); }
    catch (error) { console.warn('Unable to save arcade progress', error); }
  }, [key, value]);
  return [value, setValue] as const;
}
