import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import './pilot.css';

type Match = {id:string; game:string; board:number[]; names:string[]; width:number; turn:number; seat:number; revision:number; outcome:number|'draw'|'cancelled'|null; updated:number; invite?:string};
const titles:Record<string,string>={'tic-tac-toe':'Tic-Tac-Toe','connect-four':'Connect Four'};
const endpoint=import.meta.env.VITE_ARCADE_MATCH_API_URL;
const initial=new URLSearchParams(location.hash.slice(1));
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
export default function Pilot({user}:{user:User|null|undefined}){
  const [mode,setMode]=useState<'guest'|'account'>(()=>localStorage.getItem('arcade:match-mode')==='account'?'account':'guest');
  const [name,setName]=useState(()=>localStorage.getItem('arcade:match-name')??'');
  const [key,setKey]=useState(()=>sessionStorage.getItem('arcade:match-host')??'');
  const [game,setGame]=useState('tic-tac-toe');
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
    if(mode==='account' && user===undefined)throw new Error('Checking your account…');
    const auth=mode==='account'&&user?'Bearer '+await user.getIdToken():'Guest '+guest();
    const response=await fetch(endpoint+'/matches'+path,{method:body?'POST':'GET',headers:{Authorization:auth,...(revision!==undefined&&{'If-None-Match':String(revision)}),...(body&&{'Content-Type':'application/json'})},body:body&&JSON.stringify(body),signal:signal??AbortSignal.timeout(10000)});
    const data=await response.json();if(!response.ok)throw new Error(data.error);return data;
  },[mode,user]);
  const refresh=useCallback(async()=>await request('') as Match[],[request]);
  useEffect(()=>{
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
          revision=match.revision;
          interval=match.outcome===null?100:8000;
          if(!done && !active.signal.aborted)setMatches(old=>(old.find(x=>x.id===id)?.revision??-1)>match.revision?old:[match,...old.filter(x=>x.id!==id)]);
        } else {
          const list=await refresh();if(!done)setMatches(list);
        }
        if(!done)setError(old=>old.startsWith('Could not refresh')?'':old);}
      catch{if(!done && !active.signal.aborted)setError('Could not refresh matches. Reconnecting…');}
      finally{if(!done && !active.signal.aborted)timer=setTimeout(poll,interval);}
    }
    void poll();window.addEventListener('online',poll);document.addEventListener('visibilitychange',poll);
    return()=>{done=true;controller?.abort();clearTimeout(timer);window.removeEventListener('online',poll);document.removeEventListener('visibilitychange',poll);};
  },[refresh,request,id,invite]);
  function open(next:string){select(next);setInvite('');history.replaceState(null,'',location.pathname+'#pilot'+(next?'&match='+next:''));}
  async function act(type:string,target?:number){
    if(busy)return;setBusy(true);setError('');
    try{
      localStorage.setItem('arcade:match-name',name);
      let next:Match;
      if(type==='create'){
        next=await request('',{hostKey:key,name,game});
        sessionStorage.setItem('arcade:match-host',key);
        localStorage.setItem('arcade:invite:'+next.id,next.invite!);
      }else{
        const signature=JSON.stringify([id,m?.revision,type,target]);
        if(retry.current?.signature!==signature)retry.current={signature,actionId:crypto.randomUUID()};
        next=await request('/'+id,{type,target,name,invite,revision:m?.revision,actionId:retry.current.actionId});
        retry.current=null;
      }
      setMatches(old=>[next,...old.filter(x=>x.id!==next.id)]);open(next.id);
    }catch(e){setError(e instanceof Error?e.message:'Connection lost. Check the board before retrying.');}
    finally{setBusy(false);}
  }
  const token=m&&localStorage.getItem('arcade:invite:'+m.id);
  const link=m&&token?location.origin+location.pathname+'#pilot&match='+m.id+'&invite='+token:'';
  return <main className="match-pilot" id="main-content">
    <h1>Play with someone</h1>
    {!online?<p role="status">Offline. Reconnect to play your turn.</p>:error&&<p role="status">{error}</p>}
    <label>Player name <input maxLength={32} value={name} onChange={e=>setName(e.target.value)}/></label>
    {user&&<label>Play as <select value={mode} onChange={e=>{const next=e.target.value as typeof mode;setMode(next);localStorage.setItem('arcade:match-mode',next);setMatches([]);}}>
      <option value="guest">Guest on this device</option><option value="account">My Arcade account</option></select></label>}
    {m?<section><h2>{titles[m.game]}</h2><p>{m.names.join(' vs ')} · {status(m)}</p>
      {m.names.length===1 && !m.outcome && link&&<label>Invite link <input readOnly value={link} onFocus={e=>e.target.select()}/></label>}
      <div className="match-board" style={{gridTemplateColumns:'repeat('+m.width+',1fr)'}}>
        {m.board.map((cell,i)=><button key={i} aria-label={'Row '+(1+Math.floor(i/m.width))+', column '+(1+i%m.width)+': '+(['empty','X','O'][cell])}
          disabled={!online||busy||!!m.outcome||m.names.length<2||m.seat!==m.turn||(m.width===3?!!cell:!!m.board[i%m.width])}
          onClick={()=>void act('move',m.width===3?i:i%m.width)}>{['·','X','O'][cell]}</button>)}
      </div>
      {!m.outcome&&<button disabled={!online||busy} onClick={()=>{if(confirm('End this match?'))void act('resign');}}>Resign</button>}
      {m.outcome!==null&&m.names.length===2&&<button disabled={!online||busy} onClick={()=>void act('rematch')}>Rematch</button>}
      <button onClick={()=>open('')}>My matches</button>
    </section>:invite&&id?<button disabled={!online||busy||!name.trim()} onClick={()=>void act('join')}>Join invited match</button>:<>
      <label>Game <select aria-label="Game" value={game} onChange={e=>setGame(e.target.value)}>{Object.entries(titles).map(([v,t])=><option key={v} value={v}>{t}</option>)}</select></label>
      <label>Pilot host code <input type="password" value={key} onChange={e=>setKey(e.target.value)}/></label>
      <button disabled={!online||busy||!name.trim()||!key} onClick={()=>void act('create')}>Create match</button>
      <h2>My matches</h2>{matches.length===0&&<p>No matches yet.</p>}
      {matches.slice().sort((a,b)=>Number(status(b)==='Your turn')-Number(status(a)==='Your turn')||b.updated-a.updated).map(x=><p key={x.id}><button onClick={()=>open(x.id)}>{titles[x.game]} · {x.names.join(' vs ')} · {status(x)}</button></p>)}
    </>}
    <p><a href="/">Back to Arcade</a></p>
  </main>;
}
