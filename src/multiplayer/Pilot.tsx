import {useConfirm} from '../components/confirm';
import { replaceModalRoute } from '../modal-history.js';
import {useLastMove} from '../hooks/useLastMove';
import { createPortal } from 'react-dom';
import { Modal } from '../components/Modal';
import { GameAction } from '../components/GameFeedback';
import { ChoiceButtons, GuessBoard, Duel } from '../games/hidden-rounds/Games';
import { cleanPhraseEntry, maxPhraseLength, canSetPhrase } from '../games/hidden-rounds/phrase';
import { useCallback, useEffect, useMemo, useRef, useState, lazy, Suspense, type ReactNode } from 'react';
import type { User } from 'firebase/auth';
import './pilot.css';
const WordTilesBoard=lazy(()=>import('../games/word-tiles/WordTiles').then(m=>({default:m.WordTilesBoard})));
import type { Placement } from '../../server/src/word-tiles/engine.mjs';
import { MatchBoard } from '../games/tic-tac-toe/Board';
import { MatchBoard as FourMatchBoard, fullColumn } from '../games/connect-four/Board';
import { MatchBoard as ReversiMatchBoard } from '../games/reversi/Board';
import { cellName } from '../games/reversi/engine';

import { MatchRequestError, requestMatches, createMatch, matchReinvitation, unavailable, type Match } from './client';
import {titles} from './games';
import {boardFor, LaterBoard} from './boards';

import type {Game} from '../lobby/organize';
import { MatchList } from './MatchList';
import { matchStatus, choiceNote, revealReason, isInvitationExpired, needsMove, rematchId, rematchNote } from './matchPresentation';
import {InvitationActions,isPendingInvitation} from './Invitation';
import { useReadNotifications } from './MatchNotifications';
import {MatchDisplayName,useMatchDisplayName} from './MatchDisplayName';

export default function Pilot({games,user,game,onMatch,menuHost,onInviteFriend}:{onInviteFriend?:()=>void;games:readonly Game[];menuHost:HTMLDivElement|null;user:User|null;game:string;onMatch:(active:boolean)=>void}){
  const initial = new URLSearchParams(location.hash.slice(1));
  const [nickname,setNickname]=useState(()=>localStorage.getItem('arcade:match-name')??'');
  const [askName,setAskName]=useState(false);
  const [sharing,setSharing]=useState(initial.get('share')==='1');
  const [showList,setShowList]=useState(false);
  const [loaded,setLoaded]=useState(false);
  const [matches,setMatches]=useState<Match[]>([]);
  const [listMatches,setListMatches]=useState<Match[]>([]);
  const [listError,setListError]=useState('');
  const [id,select]=useState(initial.get('match')??'');
  const [invite,setInvite]=useState(initial.get('invite')??'');
  const incomingReinvite=initial.get('rejoin')==='1';
  // External links can change only the fragment on an already-open game.
  // Reinitialize the invitation rather than resubmitting a stale credential.
  useEffect(()=>{
    const followInvitation=()=>{if(new URLSearchParams(location.hash.slice(1)).has('invite'))location.reload();};
    window.addEventListener('hashchange',followInvitation);
    return()=>window.removeEventListener('hashchange',followInvitation);
  },[]);
  const [successor, setSuccessor] = useState<{ previous: string; match: Match }>();
  const [error,setError]=useState(''),[busy,setBusy]=useState(false);
  // A creation failure belongs to its dialog, not the currently selected board.
  const [createError,setCreateError]=useState('');
  const [tileDraftOverride,setTileDraftOverride]=useState<{key:string;placements:Placement[]}|null>(null);
  const [tileDraftWarning,setTileDraftWarning]=useState('');
  const retry=useRef<{signature:string;actionId:string}|null>(null);
  const [online,setOnline]=useState(navigator.onLine);
  useEffect(()=>{
    const update=()=>setOnline(navigator.onLine);
    window.addEventListener('online',update);window.addEventListener('offline',update);
    return()=>{window.removeEventListener('online',update);window.removeEventListener('offline',update);};
  },[]);
  const preview=useMatchDisplayName(user,online,Boolean(invite||askName));
  const name=user?preview?.name??'Player':nickname.trim();
  const m=matches.find(x=>x.id===id);
  const tileDraftKey=m?.game==='word-tiles'?m.id+':'+m.revision+':'+m.seat:'';
  const localTileDraftKey=m?.game==='word-tiles'?'arcade:word-tiles:match-draft:'+m.id+':'+m.seat:'';
  const cachedTileDraft=useMemo(()=>{
    if(!tileDraftKey||!localTileDraftKey)return null;
    try{
      const saved=JSON.parse(localStorage.getItem(localTileDraftKey)??'null');
      return saved?.key===tileDraftKey&&Array.isArray(saved.placements)?saved.placements as Placement[]:null;
    }catch{return null;}
  },[tileDraftKey,localTileDraftKey]);
  const pendingTileDraft=tileDraftOverride?.key===tileDraftKey?tileDraftOverride.placements:null;
  const request=useCallback((path:string,body?:object,revision?:number,signal?:AbortSignal)=>
    requestMatches(user,path,body,revision,signal),[user]);
  useReadNotifications(user, m, online);
  // Local persistence is immediate; the private match draft is synchronized
  // without changing turns, notifying the opponent, or blocking board input.
  useEffect(()=>{
    if(!online||!id||!m||m.game!=='word-tiles'||pendingTileDraft===null||
       m.outcome!==null||m.turn!==m.seat)return;
    const controller=new AbortController();let cancelled=false;
    const timer=setTimeout(()=>{
      void request('/'+id,{type:'draft',revision:m.revision,placements:pendingTileDraft},undefined,controller.signal)
        .then(()=>{if(!cancelled)setTileDraftWarning('');})
        .catch(()=>{if(!cancelled)setTileDraftWarning('Draft saved on this device; reconnect to sync it.');});
    },250);
    return()=>{cancelled=true;clearTimeout(timer);controller.abort();};
  },[request,id,tileDraftKey,pendingTileDraft,online]);
  const changeTileDraft=(draft:Placement[])=>{
    if(!tileDraftKey||!localTileDraftKey)return;
    setTileDraftOverride({key:tileDraftKey,placements:draft});
    try{localStorage.setItem(localTileDraftKey,JSON.stringify({key:tileDraftKey,placements:draft}));}catch{/* Offline memory remains available. */}
  };
  const open = useCallback((next: string) => {
    setSharing(false);
    setShowList(false);
    select(next);
    setInvite('');
    setError('');
    setAskName(false);
    setSuccessor(undefined);
    replaceModalRoute(null, '', location.pathname + (next ? '#match=' + next : ''));
  }, []);
  useEffect(()=>{onMatch(Boolean(id));return ()=>onMatch(false);},[id,onMatch]);
  useEffect(()=>{
    if(invite || !id)return;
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
      let interval=1500;
      if(document.hidden || !navigator.onLine){if(!done)timer=setTimeout(poll,3000);return;}
      try{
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
        if(!done)setError(old=>(old.startsWith('Could not refresh') || old===unavailable)?'':old);}
      catch(e){if(!done && !active.signal.aborted){
        if(e instanceof MatchRequestError&&e.status===404){
          setMatches(old=>old.filter(match=>match.id!==id));
          setError('Match unavailable. Ask the host for a new invitation.');
          foundSuccessor=true;
        }else setError(e instanceof Error && e.message===unavailable ? unavailable : 'Could not refresh matches. Reconnecting…');
      }}
      finally{if(!done && !active.signal.aborted && !foundSuccessor)timer=setTimeout(poll,interval);}
    }
    void poll();window.addEventListener('online',poll);document.addEventListener('visibilitychange',poll);
    return()=>{done=true;controller?.abort();clearTimeout(timer);window.removeEventListener('online',poll);document.removeEventListener('visibilitychange',poll);};
  },[request,id,invite,game,open]);
  // The directory is independent of the selected live board. Browsing the list
  // must not clear the match hash, stop its updates or restore the solo save.
  useEffect(()=>{
    if(!showList||!online)return;
    let timer:ReturnType<typeof setTimeout>;
    let controller:AbortController|undefined;
    let done=false;
    async function refresh(){
      clearTimeout(timer);
      controller?.abort();
      if(document.hidden)return;
      const active=new AbortController();controller=active;
      try{
        const list:Match[]=await request('',undefined,undefined,AbortSignal.any([active.signal,AbortSignal.timeout(10000)]));
        if(!done&&!active.signal.aborted){setListMatches(list.filter(x=>x.game===game));setLoaded(true);setListError('');}
      }catch{if(!done&&!active.signal.aborted)setListError('Could not refresh matches. Reconnecting…');}
      finally{if(!done&&!active.signal.aborted)timer=setTimeout(refresh,8000);}
    }
    void refresh();document.addEventListener('visibilitychange',refresh);
    return()=>{done=true;clearTimeout(timer);controller?.abort();document.removeEventListener('visibilitychange',refresh);};
  },[request,showList,online,game]);
  const [wordEntry, setWordEntry] = useState('');
  useEffect(() => setWordEntry(''), [id]);
  async function act(type:string,target?:number|string|object){
    if(busy||!navigator.onLine)return;
    const report=type==='create'?setCreateError:setError;
    setBusy(true);report('');
    try{
      if(!user&&type!=='create')localStorage.setItem('arcade:match-name',name);
      let next:Match;
      if(type==='create'){
        next=await createMatch(user,game,name);
      }else{
        const signature=JSON.stringify([id,m?.revision,type,target]);
        if(retry.current?.signature!==signature)retry.current={signature,actionId:crypto.randomUUID()};
        next=await request('/'+id,{type,target,name,invite,revision:m?.revision,actionId:retry.current.actionId});
        retry.current=null;
      }
      if(next.game!==game){location.replace('/games/'+next.game+'/#match='+next.id);return;}
      setMatches(old=>(old.find(x=>x.id===next.id)?.revision??-1)>next.revision ? old : [next,...old.filter(x=>x.id!==next.id)]);open(next.id);
      if(type==='create') setSharing(true);
    }catch(e){report(e instanceof Error?e.message:'Connection lost. Check the board before retrying.');}
    finally{setBusy(false);}
  }
  const ask=useConfirm();
  const latest=useRef({m,user,busy,online,act});
  latest.current={m,user,busy,online,act};
  async function resign(){
    if(!m)return;
    const waiting=isPendingInvitation(m);
    if(!await ask(waiting?'Cancel this invitation?':'Resign this match?',waiting?'Cancel invitation':'Resign'))return;
    // The match keeps syncing behind the question. Never turn a cancelled
    // invitation into a resignation, or act on a different or finished match.
    const now=latest.current;
    if(now.m?.id===m.id&&now.m.outcome===null&&isPendingInvitation(now.m)===waiting&&now.user?.uid===user?.uid)void now.act('resign');
  }
  async function reinvite(){
    if(!m?.canReinvite||busy||!online)return;
    const opponent=m.names[m.seat===1?1:0];
    const question=m.replacementPending?'Create a new re-invitation link? The previous link will stop working.':
      'Re-invite '+opponent+'? Their current access will be revoked immediately and the game will wait for whoever accepts the new link. Share it only with your intended guest.';
    if(!await ask(question,m.replacementPending?'Create new link':'Re-invite guest'))return;
    const now=latest.current,target=now.m;
    if(!target?.canReinvite||target.id!==m.id||target.replacementPending!==m.replacementPending||now.user?.uid!==user?.uid||now.busy||!now.online)return;
    setBusy(true);setError('');
    try{
      const {match}=await matchReinvitation(user,target,'issue');
      setMatches(old=>[match,...old.filter(item=>item.id!==match.id)]);
      setSharing(true);
    }catch(e){setError(e instanceof Error?e.message:'Could not re-invite the guest. Try again.');}
    finally{setBusy(false);}
  }
  function invitationRenewed(next:Match){
    setMatches(old=>[next,...old.filter(item=>item.id!==next.id)]);
  }
  function invitationRemoved(removed:string){
    setMatches(old=>old.filter(item=>item.id!==removed));
    setListMatches(old=>old.filter(item=>item.id!==removed));
    open('');
    requestAnimationFrame(()=>document.getElementById('game-menu')?.focus({preventScroll:true}));
  }
  function newMatch(){
    if(!online||busy||invite)return;
    setShowList(false);
    setSharing(false);
    setCreateError('');
    setAskName(true);
  }
  function start(){
    if(!name){setAskName(true);return;}
    void act(invite?'join':'create');
  }
const [fullNote, setFullNote] = useState<{at: string; note: ReactNode}>();
const cells = m?.board ?? [];
const {last: lastPlacement, flipped} = useLastMove(cells, id);
  // The player who just moved is on turn again, so the other one had to pass.
  const passNote = m?.game === 'reversi' && m.outcome === null && cells[lastPlacement] === m.turn
    ? `${cellName(lastPlacement).replace('row', 'Row')}: ${m.turn === m.seat ? 'your opponent has no legal move and passes' : 'you have no legal move and pass'}` : '';
  const pending = Boolean(m&&isPendingInvitation(m));
  useEffect(()=>{
    const params=new URLSearchParams(location.hash.slice(1));
    // The address can already name a match that this page is about to load.
    if(m&&params.get('match')===m.id&&params.get('share')==='1'){
      params.delete('share');
      replaceModalRoute(null,'',location.pathname+'#'+params.toString());
    }
  },[m]);
  const close = () => {
    if (busy) return;
    setShowList(false);
    setSharing(false);
    setAskName(false);
    if (invite) open('');
    document.getElementById('game-menu')?.focus({preventScroll:true});
  };
  const canRematch = m && m.outcome !== null && m.outcome!=='cancelled' && m.names.length === 2;
  const rematchLabel = successor?.previous === id ? 'Open rematch' : 'Rematch';
  const continueMatch = () => {
    if (!online || busy) return;
    if (successor?.previous === id) {
      const {match} = successor;
      setMatches(old => [match, ...old.filter(x => x.id !== match.id)]);
      open(match.id);
    }
    else void act('rematch');
  };
  const nextNote = canRematch && successor?.previous !== id ? rematchNote(m) : undefined;
  const opponent = m?.names[2 - m.seat];
  // Your name comes first, like your points in the reason.
  const resultAction = (reason?: string) => canRematch && (
    <GameAction key={m.id} result={matchStatus(m) + (m.outcome === m.seat ? '!' : '.')}
      victory={m.outcome === m.seat} disabled={!online || busy}
      detail={[reason?.replace(/\.$/, ''), m.game === 'hangman' ? m.word : m.revealedChoices ? revealReason(m) : [m.names[m.seat - 1], opponent].join(' vs '), nextNote].filter(Boolean).join('. ')}
      onClick={continueMatch}>
      {rematchLabel}
    </GameAction>
  );
  const rematchAction = resultAction();
  // Dealt once both seats are filled. Until then, and after a cancelled invitation, there is nothing to draw.
  const laterBoard = m?.gameView === undefined ? undefined : boardFor(m.game);
  const boardShowsStatus = Boolean(laterBoard) || m?.game === 'word-tiles';
  const inviting = Boolean(invite || askName || (sharing && pending));
  const dialogError = invite || (sharing && pending) ? error : createError;
  return <section className="match-pilot" aria-label="Multiplayer"
    data-match-turn={id || invite || askName || showList
      ? (m && online && !busy && !error && needsMove(m) ? 'ready' : 'waiting') : undefined}>
    {menuHost && createPortal(<>
      <button disabled={!online||busy||Boolean(invite)} title={!online?"Offline — reconnect to play multiplayer":undefined} onClick={newMatch}>{id?'New match':'Play a friend'}</button>
      {m?.canReinvite&&<button disabled={!online||busy} title={!online?'Offline — reconnect to re-invite the guest':undefined} onClick={()=>void reinvite()}>{m.replacementPending?'New re-invitation link':'Re-invite guest'}</button>}
      {pending && <button disabled={!online||busy} title={!online?"Offline — reconnect to share invitations":undefined} onClick={()=>setSharing(true)}>{m&&isInvitationExpired(m)?'Manage invitation':'Share invitation'}</button>}
      {<button disabled={!online||busy} title={!online?"Offline — reconnect to see matches":undefined} onClick={()=>{setShowList(true);setLoaded(false);setListError('');}}>My matches</button>}
      {canRematch && <button disabled={!online||busy}
        title={!online?"Offline — reconnect to start or open a rematch":undefined}
        onClick={continueMatch}>{rematchLabel}</button>}
      {id && <button disabled={busy} onClick={()=>open('')}>Back to solo</button>}
      {m && m.outcome===null && <button className="end-match" disabled={!online||busy}
        onClick={()=>void resign()}>
        {pending?'Cancel invitation':'Resign'}</button>}
      {!online && <p role="status" className="game-menu-status" title="Offline — reconnect to use multiplayer">Offline</p>}
      {id && !m && online && <p role="status" className="game-menu-status" title={error||"Loading match…"}>{error.startsWith("Match unavailable")?"Unavailable":error?"Retrying…":"Loading…"}</p>}
    </>,menuHost)}
    {inviting && <Modal id="invite-panel" title={invite?'Join match':sharing&&pending?(m?.replacementPending?'Re-invite guest':'Invite a friend'):id?'New match':'Play a friend'}
      closeLabel="Close invitation" dismissDisabled={busy} footerLabel={sharing&&pending?"Close":undefined} onClose={close}>
      <div className="settings-dialog-body">
        <strong>{titles[game]}</strong>
        {sharing && pending && m ? <InvitationActions key={m.id+':'+(m.replacementPending?'replacement':'original')} match={m} user={user} online={online} busy={busy} onRenewed={invitationRenewed} onRemoved={invitationRemoved}/> : <form onSubmit={event=>{event.preventDefault();start();}}>
          <p>{invite?incomingReinvite?'Take the reserved guest seat and continue the existing match.':'Take the open seat and start playing.':'Create a private match, then send your friend the link.'}</p>
          {user ? <MatchDisplayName result={preview} online={online}/> : <label>Nickname
            <input maxLength={32} autoComplete="nickname" value={nickname} onChange={e=>setNickname(e.target.value)} />
          </label>}
          <button className="play" disabled={!online||busy||!name}>{busy?'Connecting…':invite?'Join match':'Create match'}</button>
          {!invite&&onInviteFriend&&<button type="button" disabled={!online||busy} onClick={()=>{close();onInviteFriend();}}>Invite someone from Friends</button>}
        </form>}
        {!online && !(sharing&&pending) ? <p role="alert">Reconnect to continue.</p> : dialogError && <p role="alert">{dialogError}</p>}
      </div>
    </Modal>}
    {!inviting && !showList && (!online&&id?<p role="status">Offline. Reconnect to play your turn.</p>:error&&<p role="status">{error}</p>)}
    {m?<section inert={inviting||showList}><h2 className="match-players">{m.names.join(' vs ')}</h2>
      {tileDraftWarning&&m.game==='word-tiles'&&<p role="status">{tileDraftWarning}</p>}
      {m.lastSeatTransfer&&!m.replacementPending&&<p className="invitation-note">Guest seat {m.lastSeatTransfer.seat} rejoined.</p>}
      {pending&&<InvitationActions key={m.id+':'+(m.replacementPending?'replacement':'original')} match={m} user={user} online={online} busy={busy} onRenewed={invitationRenewed} onRemoved={invitationRemoved} inline/>}
      {m.game === 'word-tiles' && m.wordTiles ? <Suspense fallback={<p role="status">Opening board…</p>}><WordTilesBoard key={m.id} state={{...m.wordTiles,outcome:m.outcome==='cancelled'?'draw':m.outcome}} seat={m.seat} names={m.names}
        draft={pendingTileDraft??cachedTileDraft??m.wordTiles.draft??[]} onDraftChange={changeTileDraft}
        disabled={!online||busy||pending||m.outcome!==null||m.turn!==m.seat} submit={action=>void act('move',action)} next={rematchAction} status={m.outcome===null&&!online?'Offline':m.outcome===null&&busy?'Sending…':matchStatus(m)} /></Suspense> : m.game === 'hangman' ? <GuessBoard word={m.word ?? ''} guesses={m.guesses ?? []}
        round={m.id} busy={busy} over={m.outcome !== null} setter={m.seat === 1} showKeyboard={m.seat === 2 && m.outcome === null}
        disabled={!online || Boolean(m.replacementPending) || m.outcome !== null || m.turn !== m.seat}
        guess={letter => void act('move', letter)}
        empty={m.outcome !== null ? <p>Round ended before a word was set.</p>
          : pending ? <p>Waiting for your friend to join.</p>
          : m.seat === 1 ? <form className="hm-entry" onSubmit={event => {
            event.preventDefault();
            if (online && !busy && canSetPhrase(wordEntry)) void act('move', wordEntry.trim());
          }}>
            <p>You set the word. {opponent} guesses.</p>
            <label htmlFor="hm-secret">Secret word or phrase</label>
            <input id="hm-secret" value={wordEntry} autoComplete="off" autoCapitalize="characters"
              spellCheck={false} maxLength={maxPhraseLength} aria-describedby="hm-entry-limit"
              onChange={event => setWordEntry(cleanPhraseEntry(event.target.value))} />
            <div id="hm-entry-limit" className="hm-entry-limit">
              <span>3+ letters · Letters and spaces</span><span>{wordEntry.length}/{maxPhraseLength}</span>
            </div>
            <button className="play arc-action" type="submit" disabled={!online || !canSetPhrase(wordEntry)} aria-disabled={busy || undefined}>Set word or phrase</button>
          </form> : <p role="status">You guess. Waiting for {opponent} to choose a word or phrase.</p>} /> : m.game === 'rock-paper-scissors' ? <>
          <Duel player={m.choice ?? undefined} opponent={m.revealedChoices?.[3 - m.seat]} rival="Opponent"
            locked={m.opponentChosen} over={m.outcome !== null} waiting={pending ? 'Invited' : 'Choosing…'} />
          {m.names.length === 2 && <ChoiceButtons disabled={!online || busy || Boolean(m.replacementPending) || m.choice != null}
            chosen={m.choice ?? undefined} over={m.outcome !== null} choose={choice => void act('move', choice)} />}
        </> : m.game === 'tic-tac-toe' ? <MatchBoard id={m.id} cells={cells} last={lastPlacement}
          canPlay={online && !busy && needsMove(m)} play={cell => void act('move', cell)} /> : m.game === 'connect-four' ? <FourMatchBoard id={m.id} cells={cells} last={lastPlacement}
          canPlay={online && !busy && needsMove(m)} play={column => void act('move', column)}
          full={column => setFullNote({at: m.id + m.revision, note: fullColumn(column)})} /> : m.game === 'reversi' ? <ReversiMatchBoard id={m.id} cells={cells} seat={m.seat} turn={m.turn} names={m.names}
          last={lastPlacement} flipped={flipped} canPlay={online && !busy && needsMove(m)} play={cell => void act('move', cell)} />
        : laterBoard && <LaterBoard board={laterBoard} match={m} online={online} busy={busy} submit={action => act('move', action)} next={resultAction} />}
      {!pending&&!boardShowsStatus&&(m.game !== 'hangman' || m.word || m.outcome !== null)&&<div className="arc-message" role="status" aria-live={canRematch ? 'off' : 'polite'}>{m.game === 'hangman' && m.word && m.outcome === null ? m.seat === 1 ? 'You set the word. '+opponent+' is guessing.' : 'You guess. '+opponent+' set the word.' : fullNote?.at === m.id + m.revision ? fullNote.note : [passNote, choiceNote(m) ?? matchStatus(m), nextNote].filter(Boolean).join('. ')}</div>}
      {!boardShowsStatus && rematchAction}
    </section>:id&&!invite&&!error?<p role="status">Opening match…</p>:null}
    {showList&&<Modal id="matches-panel" title="My matches" closeLabel="Close matches" dismissDisabled={busy} footerLabel="Close" onClose={close}
      footerAction={<button type="button" disabled={!online||busy} title={!online?'Offline — reconnect to create a match':undefined} onClick={newMatch}>New match</button>}>
      <section className="settings-dialog-body" aria-label="My matches">
        {listError && <p role="alert">{listError}</p>}
        {loaded&&listMatches.length===0&&<p>No matches yet.</p>}
        {!online?<p role="status">Offline — reconnect to see matches.</p> :!loaded && !listError && <p role="status">Loading matches…</p>}
        {loaded && <MatchList games={games} matches={listMatches} user={user} onOpen={next=>{if(next===id)close();else open(next);}} online={online} onRemoved={removed=>{setListMatches(old=>old.filter(match=>match.id!==removed));if(removed===id){open('');setShowList(true);}}} onShare={match=>{open(match.id);setSharing(true)}} />}
      </section>
    </Modal>}
  </section>;
}
