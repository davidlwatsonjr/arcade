import {useEffect,useState} from 'react';
import type {User} from 'firebase/auth';
import {requestName} from '../cloud/displayName';

// Preview only: the server resolves the actual name when assigning the seat.
export function useMatchDisplayName(user:User|null,online:boolean,active:boolean){
  const [result,setResult]=useState<{uid:string;name:string|null}|null>(null);
  useEffect(()=>{
    setResult(null);
    if(!user||!online||!active)return;
    const controller=new AbortController();
    void requestName(user,controller.signal).then(profile=>{
      if(!controller.signal.aborted)setResult({uid:user.uid,name:profile.displayName});
    }).catch(()=>{
      if(!controller.signal.aborted)setResult({uid:user.uid,name:null});
    });
    return ()=>controller.abort();
  },[user,online,active]);
  return result?.uid===user?.uid&&online&&active?result:null;
}
export function MatchDisplayName({result,online}:{result:{name:string|null}|null;online:boolean}){
  return <p className="invitation-note" role="status">{!online?'Reconnect to load your display name.':result?.name?<>Playing as <strong>{result.name}</strong></>:result?'Your display name will be resolved when connecting.':'Loading display name…'}</p>;
}
