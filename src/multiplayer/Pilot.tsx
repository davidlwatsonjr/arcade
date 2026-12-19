import {useLastPlacement} from '../hooks/useLastPlacement';
import { createPortal } from 'react-dom';
import { Modal } from '../components/Modal';
import { GameAction } from '../components/GameFeedback';
import { ChoiceButtons, GuessBoard, Duel } from '../games/hidden-rounds/Games';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import './pilot.css';
import { legal } from '../games/reversi/engine';

import { MatchRequestError, requestMatches, titles, unavailable, type Match } from './client';

import { MatchList } from './MatchList';
import { matchStatus, needsMove, rematchId } from './matchPresentation';
import { useReadNotifications } from './MatchNotifications';

export default function Pilot({user,game,onMatch,menuHost}:{menuHost:HTMLDivElement|null;user:User|null;game:string;onMatch:(active:boolean)=>void}){
  const initial = new URLSearchParams(location.hash.slice(1));
  const [nickname,setNickname]=useState(()=>localStorage.getItem('arcade:match-name')??'');
  const name=user ? (user.displayName?.trim() || 'Player').slice(0,32) : nickname.trim();
  const [askName,setAskName]=useState(false);
  const [sharing,setSharing]=useState(false);
  const [copied,setCopied]=useState(false);
  const [showList,setShowList]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [matches,setMatches]=useState<Match[]>([]);
  const [id,select]=useState(initial.get('match')??'');
  const [invite,setInvite]=useState(initial.get('invite')??'');
  const [successor, setSuccessor] = useState<{ previous: string; match: Match }>();
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  const retry=useRef<{signature:string;actionId:string}|null>(null);
  const [online,setOnline]=useState(navigator.onLine);
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine);
    window.addEventListener('online',update);window.addEventListener('offline',update);
    return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
  },[]);
  const m=matches.find(x=>x.id===id);
  const request=useCallback((path:string,body?:object,revision?:number,signal?:AbortSignal)=>
    requestMatches(user,path,body,revision,signal),[user]);
  useReadNotifications(user, m, online);
  const open = useCallback((next: string) => {
    setCopied(false);
    setSharing(false);
    setShowList(false);
    select(next);
    setInvite('');
    setError('');
    setAskName(false);
    setSuccessor(undefined);
    history.replaceState(null, '', location.pathname + (next ? '#match=' + next : ''));
  }, []);
  useEffect(()=>{onMatch(Boolean(id));return ()=>onMatch(false);},[id,onMatch]);
  useEffect(()=>{
    if(invite || (!id && !showList))return;
    let done=false,timer:ReturnType<typeof setTimeout>,revision:number|undefined;
    let controller:AbortController|undefined;
    let watchedLive = false;
    let completed: Match | undefined;
    let nextId: string | undefined;
    let foundSuccessor = false;
    async function poll(){
      if (foundSuccessor) return;
      clearTimeout(timer);
      controller?.abort();
      const active=new AbortController();controller=active;
      let interval=id?1500:8000;
      if(document.hidden || !navigator.onLine){if(!done)timer=setTimeout(poll,3000);return;}
      try{if(id && !invite){
          const match = completed ?? await request('/' + id, undefined, revision, active.signal) as Match;
          if (done || active.signal.aborted) return;
          if(!done && !active.signal.aborted && match.game!==game){
            location.replace('/games/'+match.game+'/'+location.hash);return;
          }
          revision=match.revision;
          if (match.outcome === null) watchedLive = true;
          else completed = match;
          interval = completed ? (watchedLive ? 2000 : 8000) : 100;
          setMatches(old => (old.find(x => x.id === id)?.revision ?? -1) > match.revision
            ? old : [match, ...old.filter(x => x.id !== id)]);
          if (completed && match.names.length === 2) {
            nextId ??= await rematchId(id);
            const next: Match | null = await request('/' + nextId, undefined, undefined, active.signal)
              .catch(error => {
                // A finished match can be open before either player starts its successor.
                if (error instanceof MatchRequestError && error.status === 404) return null;
                throw error;
              });
            if (done || active.signal.aborted) return;
            if (next) {
              foundSuccessor = true;
              if (watchedLive && next.outcome === null) {
                setMatches(old => (old.find(x => x.id === next.id)?.revision ?? -1) > next.revision
                  ? old : [next, ...old.filter(x => x.id !== next.id)]);
                open(next.id);
              } else {
                setSuccessor({ previous: id, match: next });
              }
              return;
            }
          }
        } else {
          const list:Match[]=await request('',undefined,undefined,active.signal);if(!done && !active.signal.aborted){setMatches(list.filter(x=>x.game===game));setLoaded(true);}
        }
        if(!done)setError(old=>(old.startsWith('Could not refresh') || old===unavailable)?'':old);}
      catch(e){if(!done && !active.signal.aborted)setError(e instanceof Error && e.message===unavailable ? unavailable : 'Could not refresh matches. Reconnecting…');}
      finally{if(!done && !active.signal.aborted && !foundSuccessor)timer=setTimeout(poll,interval);}
    }
    void poll();window.addEventListener('online',poll);document.addEventListener('visibilitychange',poll);
    return()=>{done=true;controller?.abort();clearTimeout(timer);window.removeEventListener('online',poll);document.removeEventListener('visibilitychange',poll);};
  },[request,id,invite,showList,game,open]);
  const [wordEntry, setWordEntry] = useState('');
  useEffect(() => setWordEntry(''), [id]);
  async function act(type:string,target?:number|string){
    if(busy||!navigator.onLine)return;setBusy(true);setError('');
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
      setMatches(old=>(old.find(x=>x.id===next.id)?.revision??-1)>next.revision ? old : [next,...old.filter(x=>x.id!==next.id)]);open(next.id);
      if(type==='create') setSharing(true);
    }catch(e){setError(e instanceof Error?e.message:'Connection lost. Check the board before retrying.');}
    finally{setBusy(false);}
  }
  const token=m&&localStorage.getItem('arcade:invite:'+m.id);
  const link=m&&token?location.origin+location.pathname+'#match='+m.id+'&invite='+token:'';
  function start(){
    if(!name){setAskName(true);return;}
    void act(invite?'join':'create');
  }
  const reversi = m?.game === 'reversi';
  const discBoard = reversi && m ? m.board.map(cell => cell === 2 ? -1 : cell) : [];
  const legalCells = reversi && m ? new Set(legal(discBoard, m.turn === 1 ? 1 : -1)) : new Set<number>();
const lastPlacement = useLastPlacement(m?.board ?? [], id);
  const pending = m && m.names.length===1 && m.outcome===null;
  const close = () => {
    if (busy) return;
    setShowList(false);
    setSharing(false);
    setAskName(false);
    if (invite) open('');
    document.getElementById('game-menu')?.focus({preventScroll:true});
  };
  async function copyLink() {
    try { await navigator.clipboard.writeText(link);setCopied(true); }
    catch {setError('Select and copy the invite link above.');}
  }
  const canRematch = m && m.outcome !== null && m.names.length === 2;
  const rematchLabel = successor?.previous === id ? 'Open rematch' : 'Rematch';
  const continueMatch = () => {
    if (!online || busy) return;
    if (successor?.previous === id) open(successor.match.id);
    else void act('rematch');
  };
  const inviting = Boolean(invite || askName || (sharing && pending));
  return <section className="match-pilot" aria-label="Multiplayer"
    data-match-turn={id || invite || askName || showList
      ? (m && online && !busy && !error && needsMove(m) ? 'ready' : 'waiting') : undefined}>
    {menuHost && createPortal(<>
      {!id && <button disabled={!online||busy} title={!online?"Offline — reconnect to play multiplayer":undefined} onClick={()=>{setError('');setAskName(true);}}>Play a friend</button>}
      {pending && <button disabled={!online||busy} onClick={()=>setSharing(true)}>Share invitation</button>}
      {<button disabled={!online||busy} title={!online?"Offline — reconnect to see matches":undefined} onClick={()=>{open('');setShowList(true);setLoaded(false);}}>My matches</button>}
      {canRematch && <button disabled={!online||busy}
        title={!online?"Offline — reconnect to start or open a rematch":undefined}
        onClick={continueMatch}>{rematchLabel}</button>}
      {id && <button disabled={busy} onClick={()=>open('')}>Back to solo</button>}
      {m && m.outcome===null && <button className="end-match" disabled={!online||busy}
        onClick={()=>{if(confirm(pending?'Cancel this invitation?':'Resign this match?'))void act('resign');}}>
        {pending?'Cancel invitation':'Resign'}</button>}
      {!online && <p role="status" className="game-menu-status" title="Offline — reconnect to use multiplayer">Offline</p>}
      {id && !m && online && <p role="status" className="game-menu-status" title={error||"Loading match…"}>{error?"Retrying…":"Loading…"}</p>}
    </>,menuHost)}
    {inviting && <Modal id="invite-panel" title={invite?'Join match':pending?'Invite a friend':'Play a friend'}
      closeLabel="Close invitation" onClose={close}>
      <div className="settings-dialog-body">
        <strong>{titles[game]}</strong>
        {sharing && pending ? <>
          {link ? <>
            <p>Send this private link to one friend. It expires 48 hours after creation.</p>
            <label>Invite link<input readOnly value={link} onFocus={e=>e.target.select()} /></label>
            <button className="play" onClick={copyLink}>{copied?'Copied':'Copy invite link'}</button>
            {typeof navigator.share==='function' && <button className="access-settings" onClick={()=>void navigator.share({title:titles[game],url:link})
              .catch(e=>{if(e.name!=='AbortError')setError('Use Copy invite link instead.');})}>Share link</button>}
          </> : <p>Open this invitation in the browser that created it to copy its link, or create a new match.</p>}
        </> : <form onSubmit={event=>{event.preventDefault();start();}}>
          <p>{invite?'Take the open seat and start playing.':'Create a private match, then send your friend the link.'}</p>
          {user ? <p>Playing as <strong>{name}</strong></p> : <label>Nickname
            <input maxLength={32} autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)} />
          </label>}
          <button className="play" disabled={!online||busy||!name}>{busy?'Connecting…':invite?'Join match':'Create match'}</button>
        </form>}
        {!online ? <p role="alert">Reconnect to continue.</p> : error && <p role="alert">{error}</p>}
      </div>
    </Modal>}
    {!inviting && !showList && (!online&&id?<p role="status">Offline. Reconnect to play your turn.</p>:error&&<p role="status">{error}</p>)}
    {m?<section><h2 className="match-players">{m.names.join(' vs ')}</h2>
      {reversi && <p>You play {m.seat === 1 ? 'lavender' : 'gold'}.</p>}
      {m.game === 'hangman' ? (m.word ? <GuessBoard word={m.word} guesses={m.guesses ?? []}
        disabled={!online || busy || m.outcome !== null || m.turn !== m.seat}
        guess={letter => void act('move', letter)} /> : m.names.length === 2 && m.seat === 1 && m.outcome === null &&
        <form onSubmit={event => { event.preventDefault(); void act('move', wordEntry.trim().toUpperCase()); }}>
          <label>Secret word <input value={wordEntry} autoComplete="off" maxLength={20}
            onChange={event => setWordEntry(event.target.value)} /></label>
          <button className="play arc-action" type="submit" disabled={!online || busy || !/^[A-Za-z]{3,20}$/.test(wordEntry.trim())}>Set word</button>
        </form>) : m.game === 'rock-paper-scissors' ? <>
          <Duel player={m.choice ?? undefined} opponent={m.revealedChoices?.[3 - m.seat]} rival="Opponent" />
          {m.names.length === 2 && m.outcome === null && <ChoiceButtons disabled={!online || busy || m.choice != null}
            choose={choice => void act('move', choice)} />}
        </> : <div className={reversi ? "match-board reversi-match-grid" : m.width===7?"match-board connect-grid":"match-board"} style={{gridTemplateColumns:'repeat('+m.width+',1fr)'}}>
        {m.board.map((cell,i)=><button data-last={lastPlacement===i || undefined} key={i} className={reversi ? "reversi-match-cell p"+cell : m.width===7?"connect-cell p"+cell:undefined} aria-label={'Row '+(1+Math.floor(i/m.width))+', column '+(1+i%m.width)+': '+((reversi ? ['empty','lavender disc','gold disc'] : m.width===7?['empty','first player disc','second player disc']:['empty','X','O'])[cell])}
          disabled={!online||busy||!!m.outcome||m.names.length<2||m.seat!==m.turn||(reversi ? !legalCells.has(i) : m.width===3?!!cell:!!m.board[i%m.width])}
          onClick={()=>void act('move',m.width===7?i%m.width:i)}>{reversi || m.width===7?<span/>:['·','X','O'][cell]}</button>)}
      </div>}
      {pending && <button className="play arc-action" disabled={!online||busy} onClick={()=>setSharing(true)}>Share invitation</button>}
      <div className="arc-message" role="status">{matchStatus(m)}</div>
      {canRematch && (
        <GameAction key={m.id} result={matchStatus(m) + (m.outcome === m.seat ? '!' : '.')}
          victory={m.outcome === m.seat} disabled={!online || busy}
          detail={m.game === 'hangman' ? m.word : m.names.join(' vs ')}
          onClick={continueMatch}>
          {rematchLabel}
        </GameAction>
      )}
      {reversi && <div className="arc-score">Lavender {m.board.filter(cell => cell === 1).length} · Gold {m.board.filter(cell => cell === 2).length}</div>}
    </section>:id&&!invite&&!error?<p role="status">Opening match…</p>:null}
    {showList&&!id&&<Modal id="matches-panel" title="My matches" closeLabel="Close matches" onClose={close}>
      <section className="settings-dialog-body" aria-label="My matches">
        {error && <p role="alert">{error}</p>}
        {loaded&&matches.length===0&&<p>No matches yet.</p>}
        {!online?<p role="status">Offline — reconnect to see matches.</p>:!loaded && !error && <p role="status">Loading matches…</p>}
        {loaded && <MatchList matches={matches} user={user} onOpen={open} online={online} />}
      </section>
    </Modal>}
  </section>;
}
