import {useCallback,useMemo,useSyncExternalStore} from 'react';
import {accountKey} from '../cloud/local';
import {lobbySectionsKey,profileChanged,readProfileSetting,subscribeProfile} from '../cloud/profile';

type Sections = Record<string,boolean>;
const parse = (raw:string|null):Sections => {
  try { return JSON.parse(raw??'{}')??{}; } catch { return {}; }
};

// Disclosure state is presentation state for this browser and account, not a
// cloud preference that another tab/device can overwrite while browsing.
// The old profile value seeds existing accounts until their first local change.
export function useLobbySections(account:string|null) {
  const key=account?accountKey(account,lobbySectionsKey):lobbySectionsKey;
  const read=useCallback(()=>localStorage.getItem(key)??readProfileSetting(lobbySectionsKey,account),[key,account]);
  const raw=useSyncExternalStore(subscribeProfile,read);
  const sections=useMemo(()=>parse(raw),[raw]);
  const setSections=useCallback((update:(current:Sections)=>Sections)=>{
    try {
      localStorage.setItem(key,JSON.stringify(update(parse(read()))));
      window.dispatchEvent(new Event(profileChanged));
    } catch(error) { console.warn('Unable to save lobby disclosure settings',error); }
  },[key,read]);
  return [sections,setSections] as const;
}
