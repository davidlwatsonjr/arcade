import {useEffect,useRef,useState} from 'react';
import type {User} from 'firebase/auth';
import {FriendsError,friendsRequest,type Overview} from './client';

type State={account:string|null;view?:Overview;error?:string;sentTo:Record<string,string>};
const empty=(account:string|null):State=>({account,sentTo:{}});

// Loads once per page and again when the player returns. It repeats only while
// Friends is open, so an idle lobby adds no background traffic.
export function useFriends(user:User|null,online:boolean,open:boolean) {
  const account=user?.uid??null;
  const [state,setState]=useState<State>(()=>empty(account));
  const current=state.account===account?state:empty(account);
  const active=useRef(account);
  active.current=account;
  // A late answer for a previous account must not replace the current one.
  const update=(change:(previous:State)=>State)=>{
    if(active.current===account)setState(previous=>change(previous.account===account?previous:empty(account)));
  };
  const latest=useRef(0),settled=useRef(0),loadedAt=useRef(0);
  const newest=useRef<Overview>(undefined);

  // Only the newest answer for the current account is kept.
  async function refresh(signal?:AbortSignal) {
    if(!user||!online||active.current!==account)return;
    const request=++latest.current;
    const fresh=()=>request===latest.current&&!signal?.aborted;
    try{
      const view=await friendsRequest<Overview>(user,'',{signal});
      if(!fresh())return;
      loadedAt.current=Date.now();settled.current=request;newest.current=view;
      update(previous=>({account,view,sentTo:previous.sentTo}));
    }catch(error){
      if(fresh())update(previous=>({...previous,error:
        error instanceof FriendsError?error.status===404?'Friends is currently unavailable. You can still play with an invite link.':error.message:new FriendsError('unavailable',0).message}));
    }
  }
  useEffect(()=>{
    if(!user||!online)return;
    const controller=new AbortController();
    let timer:ReturnType<typeof setTimeout>|undefined;
    async function load(){
      clearTimeout(timer);
      if(!document.hidden)await refresh(controller.signal);
      if(open&&!controller.signal.aborted){clearTimeout(timer);timer=setTimeout(load,15000);}
    }
    const onReturn=()=>{if(!document.hidden&&Date.now()-loadedAt.current>(open?1000:30000))void load();};
    // Closing Friends can interrupt a reload that a change was waiting for.
    if(open||!current.view||settled.current!==latest.current)void load();
    window.addEventListener('focus',onReturn);
    document.addEventListener('visibilitychange',onReturn);
    return ()=>{
      controller.abort();clearTimeout(timer);
      window.removeEventListener('focus',onReturn);
      document.removeEventListener('visibilitychange',onReturn);
    };
    // The account, connection and dialog own the lifetime of these requests.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[user,online,open]);

  return {
    view:current.view,
    /** The view as of the last completed load, for checks right after a change. */
    newest:()=>newest.current,
    error:current.error,sentTo:current.sentTo,refresh,
    /** Runs one change, then reloads. Rejects with a message for the player. */
    async act<T=unknown>(path:string,body:object={},method='POST'):Promise<T>{
      if(!user)throw new FriendsError('unavailable',401);
      try{return await friendsRequest<T>(user,path,{method,body});}
      catch(error){throw error instanceof FriendsError?error:new FriendsError('unavailable',0);}
      finally{await refresh();}
    },
    /** The address stays in this page's memory only; the server never returns it. */
    remember:(id:string,email:string)=>update(previous=>({...previous,sentTo:{...previous.sentTo,[id]:email}})),
  };
}
export type Friends=ReturnType<typeof useFriends>;
