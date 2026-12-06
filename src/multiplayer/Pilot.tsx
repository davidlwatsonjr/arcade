import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import './pilot.css';

type Match = {id:string; game:string; board:number[]; names:string[]; width:number; turn:number; seat:number; revision:number; outcome:number|'draw'|'cancelled'|null; updated:number; invite?:string};
const titles:Record<string,string>={'tic-tac-toe':'Tic-Tac-Toe','connect-four':'Connect Four'};
const endpoint=import.meta.env.VITE_ARCADE_MATCH_API_URL;
function guest(){
  let key=localStorage.getItem('arcade:match-guest');
  if(!key){key=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');localStorage.setItem('arcade:match-guest',key);}
  return key;
}
function status(m:Match){
  if(m.outcome==='cancelled')return 'Cancelled';
  if(m.outcome==='draw')return 'Draw';
  if(m.outcome!==null)return m.outcome===m.seat?'You won':'Opponent won';
  if(m.names.length===1)return 'Invite pending';
  return m.turn===m.seat?'Your turn':'Waiting for opponent';
}
const unavailable = 'Multiplayer is currently unavailable. Please try again later.';

export default function Pilot({user,game,onMatch}:{user:User|null;game:string;onMatch:(active:boolean)=>void}){
  const initial = new URLSearchParams(location.hash.slice(1));
  const [nickname,setNickname]=useState(()=>localStorage.getItem('arcade:match-name')??'');
  const name=user ? (user.displayName?.trim() || 'Player').slice(0,32) : nickname.trim();
  const [askName,setAskName]=useState(false);
  const [copied,setCopied]=useState(false);
  const [showList,setShowList]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [matches,setMatches]=useState<Match[]>([]);
  const [id,select]=useState(initial.get('match')??'');
  const [invite,setInvite]=useState(initial.get('invite')??'');
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const retry=useRef<{signature:string;actionId:string}|null>(null);
  const [online,setOnline]=useState(navigator.onLine);
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine);
    window.addEventListener('online',update);window.addEventListener('offline',update);
    return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
  },[]);
  const m=matches.find(x=>x.id===id);
  const request=useCallback(async(path:string,body?:object,revision?:number,signal?:AbortSignal)=>{
    const auth=user?'Bearer '+await user.getIdToken():'Guest '+guest();
    const response=await fetch(endpoint+'/matches'+path,{method:body?'POST':'GET',headers:{Authorization:auth,...(revision!==undefined&&{'If-None-Match':String(revision)}),...(body&&{'Content-Type':'application/json'})},body:body&&JSON.stringify(body),signal:signal??AbortSignal.timeout(10000)});
    const data=await response.json();if(!response.ok)throw new Error(data.error === 'not_found' ? unavailable : data.error);return data;
  },[user]);
  useEffect(()=>{onMatch(Boolean(id));return ()=>onMatch(false);},[id,onMatch]);
  useEffect(()=>{
    if(invite || (!id && !showList))return;
    let done=false,timer:ReturnType<typeof setTimeout>,revision:number|undefined;
    let controller:AbortController|undefined;
    async function poll(){
      clearTimeout(timer);
      controller?.abort();
      const active=new AbortController();controller=active;
      let interval=id?1500:8000;
      if(document.hidden || !navigator.onLine){if(!done)timer=setTimeout(poll,3000);return;}
      try{if(id && !invite){
          const match=await request('/'+id,undefined,revision,active.signal) as Match;
          if(!done && !active.signal.aborted && match.game!==game){
            location.replace('/games/'+match.game+'/'+location.hash);return;
          }
          revision=match.revision;
          interval=match.outcome===null?100:8000;
          if(!done && !active.signal.aborted)setMatches(old=>(old.find(x=>x.id===id)?.revision??-1)>match.revision?old:[match,...old.filter(x=>x.id!==id)]);
        } else {
          const list:Match[]=await request('',undefined,undefined,active.signal);if(!done && !active.signal.aborted){setMatches(list.filter(x=>x.game===game));setLoaded(true);}
        }
        if(!done)setError(old=>(old.startsWith('Could not refresh') || old===unavailable)?'':old);}
      catch(e){if(!done && !active.signal.aborted)setError(e instanceof Error && e.message===unavailable ? unavailable : 'Could not refresh matches. Reconnecting…');}
      finally{if(!done && !active.signal.aborted)timer=setTimeout(poll,interval);}
    }
    void poll();window.addEventListener('online',poll);document.addEventListener('visibilitychange',poll);
    return()=>{done=true;controller?.abort();clearTimeout(timer);window.removeEventListener('online',poll);document.removeEventListener('visibilitychange',poll);};
  },[request,id,invite,showList,game]);
  function open(next:string){setCopied(false);select(next);setInvite('');setError('');setAskName(false);history.replaceState(null,'',location.pathname+(next?'#match='+next:''));}
  async function act(type:string,target?:number){
    if(busy)return;setBusy(true);setError('');
    try{
      if(!user)localStorage.setItem('arcade:match-name',name);
      let next:Match;
      if(type==='create'){
        next=await request('',{name,game});
        localStorage.setItem('arcade:invite:'+next.id,next.invite!);
      }else{
        const signature=JSON.stringify([id,m?.revision,type,target]);
        if(retry.current?.signature!==signature)retry.current={signature,actionId:crypto.randomUUID()};
        next=await request('/'+id,{type,target,name,invite,revision:m?.revision,actionId:retry.current.actionId});
        retry.current=null;
      }
      if(next.game!==game){location.replace('/games/'+next.game+'/#match='+next.id);return;}
      setMatches(old=>[next,...old.filter(x=>x.id!==next.id)]);open(next.id);
    }catch(e){setError(e instanceof Error?e.message:'Connection lost. Check the board before retrying.');}
    finally{setBusy(false);}
  }
  const token=m&&localStorage.getItem('arcade:invite:'+m.id);
  const link=m&&token?location.origin+location.pathname+'#match='+m.id+'&invite='+token:'';
  function start(){
    if(!name){setAskName(true);return;}
    void act(invite?'join':'create');
  }
  if(!online && !id)return null;
  return <section className="match-pilot" aria-label="Multiplayer">
    {!online?<p role="status">Offline. Reconnect to play your turn.</p>:error&&<p role="status">{error}</p>}
    {m?<section><h2>{titles[m.game]}</h2><p>{m.names.join(' vs ')} · {status(m)}</p>
      {m.names.length===1 && !m.outcome && link&&<><label>Invite link <input readOnly value={link} onFocus={e=>e.target.select()}/></label><button onClick={async()=>{try{await navigator.clipboard.writeText(link);setCopied(true);}catch{setError('Select and copy the invite link above.');}}}>{copied?'Copied':'Copy invite link'}</button></>}
      <div className={m.width===7?"match-board connect-grid":"match-board"} style={{gridTemplateColumns:'repeat('+m.width+',1fr)'}}>
        {m.board.map((cell,i)=><button key={i} className={m.width===7?"connect-cell p"+cell:undefined} aria-label={'Row '+(1+Math.floor(i/m.width))+', column '+(1+i%m.width)+': '+((m.width===7?['empty','first player disc','second player disc']:['empty','X','O'])[cell])}
          disabled={!online||busy||!!m.outcome||m.names.length<2||m.seat!==m.turn||(m.width===3?!!cell:!!m.board[i%m.width])}
          onClick={()=>void act('move',m.width===3?i:i%m.width)}>{m.width===7?<span/>:['·','X','O'][cell]}</button>)}
      </div>
      {!m.outcome&&<button disabled={!online||busy} onClick={()=>{if(confirm('End this match?'))void act('resign');}}>Resign</button>}
      {m.outcome!==null&&m.names.length===2&&<button disabled={!online||busy} onClick={()=>void act('rematch')}>Rematch</button>}
    </section>:id&&!invite?<p role="status">{!error && 'Opening match…'}</p>:<>
      {(askName || (invite && !user && !name)) && !user && <label>Nickname <input autoFocus maxLength={32} autoComplete="nickname" value={nickname} onChange={e=>{setAskName(true);setNickname(e.target.value);}} onKeyDown={e=>{if(e.key==='Enter' && name)start();}}/></label>}
      <button disabled={!online||busy||(askName&&!name)} onClick={start}>{invite?'Join match':askName?'Create match':'Play a friend'}</button>
    </>}
    {!invite && <button disabled={busy} onClick={()=>{open('');setShowList(id?true:!showList);setLoaded(false);}}>{showList&&!id?'Hide matches':'My matches'}</button>}
    {id && <button disabled={busy} onClick={()=>{open('');setShowList(false);}}>Back to solo</button>}
    {showList&&!id&&<section aria-label="My matches">{loaded&&matches.length===0&&<p>No matches yet.</p>}
      {matches.slice().sort((a,b)=>Number(status(b)==='Your turn')-Number(status(a)==='Your turn')||b.updated-a.updated).map(x=><p key={x.id}><button onClick={()=>open(x.id)}>{x.names.join(' vs ')} · {status(x)}</button></p>)}
    </section>}
  </section>;
}
