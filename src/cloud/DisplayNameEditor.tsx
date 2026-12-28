import {useEffect, useRef, useState, type FormEvent} from 'react';
import type {User} from 'firebase/auth';
import {apiUrl} from './config';
import './style.css';

type DisplayName = {displayName:string; revision:number};

async function requestName(user:User,signal:AbortSignal,body?:DisplayName):Promise<DisplayName> {
  const response=await fetch(new URL('/v1/profile/display-name',apiUrl),{
    method:body?'PUT':'GET',
    headers:{Authorization:'Bearer '+await user.getIdToken(),...(body?{'Content-Type':'application/json'}:{})},
    body:body?JSON.stringify({displayName:body.displayName,baseRevision:body.revision}):undefined,
    signal:AbortSignal.any([signal,AbortSignal.timeout(15000)]),
    cache:'no-store',
  });
  if(response.status===409)throw new Error('conflict');
  if(response.status===400)throw new Error('invalid');
  if(!response.ok)throw new Error('unavailable');
  const data=await response.json();
  if(typeof data.displayName!=='string'||!Number.isSafeInteger(data.revision)||data.revision<0)throw new Error('unavailable');
  return {displayName:data.displayName,revision:data.revision};
}

// Render with key=user.uid. No persistent cache or writes through the bulk Profile.
export default function DisplayNameEditor({user,online}:{user:User;online:boolean}) {
  const [profile,setProfile]=useState<DisplayName|null>(null);
  const [draft,setDraft]=useState<DisplayName|null>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [conflict,setConflict]=useState(false);
  const operation=useRef<AbortController|null>(null);
  const editing=useRef(false);
  const editButton=useRef<HTMLButtonElement>(null);
  const input=useRef<HTMLInputElement>(null);
  const returnFocus=useRef(false);

  function begin(){
    operation.current?.abort();
    const controller=new AbortController();operation.current=controller;
    setBusy(true);setMessage('');
    return controller;
  }
  async function refresh(discardDraft=false){
    if(!online)return;
    const task=begin();
    try{
      const latest=await requestName(user,task.signal);
      if(task.signal.aborted)return;
      setProfile(latest);
      if(discardDraft){setDraft(null);editing.current=false;setConflict(false);returnFocus.current=true;}
    }catch{
      if(!task.signal.aborted)setMessage('Display name unavailable. Try again.');
    }finally{
      if(!task.signal.aborted){setBusy(false);operation.current=null;}
    }
  }
  useEffect(()=>{
    setBusy(false);
    if(online&&!editing.current)void refresh();
    const onFocus=()=>{if(online&&!editing.current&&!operation.current)void refresh();};
    window.addEventListener('focus',onFocus);
    return ()=>{operation.current?.abort();operation.current=null;window.removeEventListener('focus',onFocus);};
    // The UID-keyed mount and online changes own the lifetime of requests.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  },[user.uid,online]);
  const isEditing=draft!==null;
  useEffect(()=>{
    if(isEditing)input.current?.focus();
  },[isEditing]);
  useEffect(()=>{
    if(!draft&&!busy&&returnFocus.current){returnFocus.current=false;editButton.current?.focus();}
  },[draft,busy]);

  function edit(){
    if(!profile||busy||!online)return;
    editing.current=true;setDraft({...profile});setConflict(false);setMessage('');
  }
  function cancel(){
    editing.current=false;setDraft(null);setConflict(false);setMessage('');returnFocus.current=true;
    void refresh();
  }
  async function save(event:FormEvent){
    event.preventDefault();
    if(!draft||!online||busy||conflict)return;
    const task=begin();
    try{
      const next=await requestName(user,task.signal,draft);
      if(task.signal.aborted)return;
      setProfile(next);setDraft(null);editing.current=false;returnFocus.current=true;setMessage('Display name saved.');
    }catch(error){
      if(task.signal.aborted)return;
      const reason=error instanceof Error?error.message:'';
      if(reason==='conflict'){
        setConflict(true);setMessage('Display name changed on another device. Refresh before editing again.');
      }else if(reason==='invalid')setMessage('Use 1–32 characters, without email addresses or control characters.');
      else setMessage('Could not confirm the save. Refresh or try again.');
    }finally{
      if(!task.signal.aborted){setBusy(false);operation.current=null;}
    }
  }

  return <section className="display-name-editor" aria-label="Arcade display name">
    {draft?<form onSubmit={save}>
      <label htmlFor="arcade-display-name">Display name</label>
      <input id="arcade-display-name" ref={input} autoComplete="nickname" value={draft.displayName}
        onChange={event=>setDraft({...draft,displayName:event.target.value})} disabled={!online||busy||conflict} aria-describedby="display-name-status"/>
      <div className="display-name-actions">
        <button type="submit" disabled={!online||busy||conflict||!draft.displayName.trim()}>Save</button>
        <button type="button" disabled={busy} onClick={cancel}>Cancel</button>
        {conflict&&<button type="button" disabled={!online||busy} onClick={()=>void refresh(true)}>Refresh display name</button>}
      </div>
    </form>:<>
      <p className="display-name-value"><span>Display name</span><strong>{profile?.displayName??'—'}</strong></p>
      <button ref={editButton} type="button" disabled={!online||busy||!profile} onClick={edit}>Edit display name</button>
      {!profile&&!busy&&online&&<button type="button" onClick={()=>void refresh()}>Retry display name</button>}
    </>}
    <p id="display-name-status" className="display-name-status" role="status">
      {!online?'Offline — reconnect to change display name.':busy?'Working…':message}
    </p>
  </section>;
}
