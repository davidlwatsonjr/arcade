import {useConfirm} from '../../components/confirm';
import {useEffect,useId,useLayoutEffect,useMemo,useRef,useState,useContext,type ReactNode} from 'react';
import {CENTER,SIZE,values,premium,evaluate,play,playerView,start,shuffle,type Action,type Placement,type PlayerView,type State} from '../../../server/src/word-tiles/engine.mjs';
import {usePersistentState} from '../../hooks/usePersistentState';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {GameSetupChoice} from '../../settings/GameSettings';
import {LearningTip} from '../../learning/Learning';
import {SaveBlocked} from '../../cloud/local';
import {computerDelay} from '../../accessibility/preferences';
import './style.css';

const bonusNames:Record<string,string>={DW:'Double word',TW:'Triple word',DL:'Double letter',TL:'Triple letter'};
function Tile({letter,blank=false}:{letter:string;blank?:boolean}){
 return <span className={'wt-tile'+(blank?' wt-blank':'')}><b>{letter==='?'?'★':letter}</b>{' '}<small>{blank?0:values[letter]}</small></span>;
}
// Its own component so a turn played elsewhere remounts it and closes a stale question.
function PassButton({disabled,pass}:{disabled:boolean;pass:()=>void}){
 const ask=useConfirm(),latest=useRef({disabled,pass});
 latest.current={disabled,pass};
 return <button disabled={disabled} onClick={async()=>{
  if(await ask('Pass this turn?','Pass turn')&&!latest.current.disabled)latest.current.pass();
 }}>Pass</button>;
}
// `next` is the replay or rematch action; it takes the place of the turn controls once the game ends.
// `status` names the result, or who is still to act.
export function WordTilesBoard({state,seat,names,disabled,submit,draft:providedDraft,onDraftChange,next,status}:{state:PlayerView;seat:number;names:string[];disabled:boolean;submit:(action:Action)=>void;draft?:Placement[];onDraftChange?:(draft:Placement[])=>void;next?:ReactNode;status?:string}){
 const [localDraft,setLocalDraft]=useState<Placement[]>([]),[selected,select]=useState<number|null>(null),[sourceCell,setSourceCell]=useState<number|null>(null),[exchange,setExchange]=useState(false),[swaps,setSwaps]=useState<number[]>([]),[blank,setBlank]=useState<{cell:number;slot:number}|null>(null),[focus,setFocus]=useState(CENTER);
 const draft=providedDraft??localDraft;
 const setDraft=(update:Placement[]|((previous:Placement[])=>Placement[]))=>{
  const value=typeof update==='function'?update(draft):update;
  if(onDraftChange)onDraftChange(value);else setLocalDraft(value);
 };
 const [order,setOrder]=useState(()=>state.rack.map((_,i)=>i));
 const selectedDraft=sourceCell===null?undefined:draft.find(p=>p.cell===sourceCell);
 const used=new Set(draft.map(p=>p.slot)),preview=useMemo(()=>evaluate(state.board,state.rack,draft),[state.board,state.rack,draft]);
 const clear=()=>{setDraft([]);select(null);setSourceCell(null);setBlank(null);setSwaps([]);setExchange(false);};
 // Rack -> board replaces a provisional tile; permanently played tiles cannot move.
 const put=(cell:number,slot:number,letter?:string)=>{
  if(disabled||exchange||state.board[cell]||used.has(slot))return;
  if(state.rack[slot]==='?'&&!letter){setBlank({cell,slot});return;}
  setDraft(old=>[...old.filter(p=>p.cell!==cell),{cell,slot,letter:letter??state.rack[slot]}]);
  select(null);setSourceCell(null);setBlank(null);
 };
 // Recall only the selected placement; its rack slot and blank identity are unchanged.
 const returnToRack=(cell:number)=>{
  if(disabled||exchange||!draft.some(p=>p.cell===cell))return;
  setDraft(old=>old.filter(p=>p.cell!==cell));
  select(null);setSourceCell(null);setBlank(null);
 };
 // Draft -> board moves the source and returns any displaced tile to the rack.
 const move=(from:number,to:number)=>{
  if(disabled||exchange||state.board[to]){setSourceCell(null);return;}
  if(from===to){returnToRack(from);return;}
  const source=draft.find(p=>p.cell===from);
  if(!source)return;
  setDraft(old=>[...old.filter(p=>p.cell!==from&&p.cell!==to),{...source,cell:to}]);
  select(null);setSourceCell(null);
 };
 const choose=(cell:number)=>{
  if(disabled||exchange||state.board[cell])return;
  if(selected!==null){put(cell,selected);return;}
  if(sourceCell!==null){
   if(draft.some(p=>p.cell===sourceCell)){move(sourceCell,cell);return;}
   setSourceCell(sourceCell===cell?null:cell);return;
  }
  setSourceCell(cell);
 };
 const chooseRack=(slot:number)=>{
  if(disabled)return;
  if(used.has(slot)){
   if(selectedDraft)returnToRack(selectedDraft.cell);
   return;
  }
  setBlank(null);
  if(exchange){setSwaps(old=>old.includes(slot)?old.filter(x=>x!==slot):[...old,slot]);return;}
  if(sourceCell!==null){put(sourceCell,slot);return;}
  select(selected===slot?null:slot);setSourceCell(null);
 };
 // Selections belong to one turn, and a resignation can end the game without one. Keep the board itself mounted so focus and zoom survive the turn change.
 const dealt=state.rack.join(''),[turn,setTurn]=useState({moves:state.moves,outcome:state.outcome,dealt});
 if(turn.moves!==state.moves||turn.outcome!==state.outcome||turn.dealt!==dealt){
  setTurn({moves:state.moves,outcome:state.outcome,dealt});setLocalDraft([]);select(null);setSourceCell(null);setBlank(null);setSwaps([]);setExchange(false);
  if(turn.dealt!==dealt)setOrder(state.rack.map((_,i)=>i));
 }
 const last=state.last,over=state.outcome!==null,feedback=useId();
 const game=useRef<HTMLDivElement>(null),frame=useRef<HTMLDivElement>(null),picker=useRef<HTMLDivElement>(null);
 const cellAt=(i:number)=>frame.current?.querySelector<HTMLElement>('[data-cell="'+i+'"]');
 // A control that disables or removes itself drops keyboard focus; return it to the board.
 // Leaving a control that still works is the player's choice and is left alone.
 const held=useRef<Element|null>(null);
 useEffect(()=>{
  if(!held.current||game.current?.closest('[inert],[hidden]'))return;
  const active=document.activeElement;
  if((!active||active===document.body||active===held.current)&&(!held.current.isConnected||held.current.matches(':disabled')))(exchange?game.current?.querySelector<HTMLElement>('.wt-rack button'):cellAt(focus))?.focus({preventScroll:true});
 });
 useEffect(()=>{
  if(!blank)return;
  picker.current?.querySelector('button')?.focus({preventScroll:true});
  // Every letter must be reachable on a short phone.
  picker.current?.scrollIntoView({block:'nearest',behavior:'instant'});
 },[blank]);
 // Narrow phones can enlarge the board inside its own frame; start at the tiles in play.
 const [zoom,setZoom]=useState(false);
 useLayoutEffect(()=>{
  const box=frame.current,focused=box?.querySelector<HTMLElement>('.wt-cell:focus-visible'),cell=focused??cellAt(sourceCell??draft.at(-1)?.cell??last?.cells[0]??focus);
  if(!zoom||!box||!cell)return;
  box.scrollLeft=cell.offsetLeft+cell.offsetWidth/2-box.clientWidth/2;
  box.scrollTop=cell.offsetTop+cell.offsetHeight/2-box.clientHeight/2;
 },[zoom,state.moves]);
 return <div ref={game} className={'wt-game'+(blank?' choosing-blank':'')+(over?' over':'')}
  onFocus={e=>{held.current=e.target;}} onBlur={e=>{if(e.relatedTarget||(e.target.isConnected&&!e.target.matches(':disabled')))held.current=null;}}>
  <div className="wt-scorebar">{[1,2].map(s=><div key={s} className={'wt-player'+(state.turn===s&&state.outcome===null?' current':'')}>
   <span>{s===seat?'You':names[s-1]??'Friend'}</span><strong>{state.scores[s-1]}</strong><small>{[!over&&state.turn===s&&'● Turn',s!==seat&&state.opponentCount+(state.opponentCount===1?' tile':' tiles')].filter(Boolean).join(' · ')||'Score'}</small>
  </div>)}<div className="wt-bag"><span>Bag</span><strong>{state.remaining}</strong><small>tiles left</small></div></div>
  <div ref={frame} className={'wt-frame'+(zoom?' zoomed':'')}><div className="wt-board" role="group" aria-label="Word Tiles board" onKeyDown={e=>{
   const steps:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-SIZE,ArrowDown:SIZE};if(!(e.key in steps))return;
   e.preventDefault();const step=steps[e.key],i=focus+step;
   // Stop at the edges instead of wrapping to another row or jumping to a corner.
   if(i<0||i>=SIZE*SIZE||(Math.abs(step)===1&&Math.floor(i/SIZE)!==Math.floor(focus/SIZE)))return;
   setFocus(i);cellAt(i)?.focus();
  }}>
  {state.board.map((tile,i)=>{const placed=draft.find(p=>p.cell===i),bonus=premium(i),isLast=last?.cells.includes(i);
   return <button type="button" key={i} data-cell={i} tabIndex={i===focus?0:-1} onFocus={()=>setFocus(i)} className={'wt-cell '+bonus.toLowerCase()+(placed?' draft':'')+(sourceCell===i?' selected-draft':'')+(isLast?' last':'')} aria-label={'Row '+(Math.floor(i/SIZE)+1)+', column '+(i%SIZE+1)+': '+(tile?tile.letter+' '+(tile.blank?0:values[tile.letter])+' points'+(tile.blank?' blank':'')+(isLast?', last played':''):placed?placed.letter+' '+(state.rack[placed.slot]==='?'?0:values[placed.letter])+' points, draft':i===CENTER?'★ center star, double word':bonus?bonus+' '+bonusNames[bonus]:'empty')} aria-pressed={sourceCell===i} aria-disabled={disabled||!!tile||exchange} onClick={()=>choose(i)}
    onDragOver={e=>{if(!disabled&&!tile&&!exchange)e.preventDefault();}} onDrop={e=>{e.preventDefault();const raw=e.dataTransfer.getData('text/word-tile');const [kind,number]=raw.split(':');const n=Number(number);if(!Number.isInteger(n))return;if(kind==='rack'&&n>=0&&n<state.rack.length)put(i,n);else if(kind==='board')move(n,i);}} draggable={!!placed&&!disabled&&!exchange} onDragStart={e=>{if(!placed||disabled||exchange){e.preventDefault();return;}e.dataTransfer.setData('text/word-tile','board:'+i);}}>
    {tile?<Tile {...tile}/>:placed?<Tile letter={placed.letter} blank={state.rack[placed.slot]==='?'}/>:i===CENTER?'★':bonus}</button>;
  })}
  </div></div>
  <div className="wt-rack" role="group" aria-label="Your tiles" onDragOver={e=>{if(!disabled&&!exchange)e.preventDefault();}} onDrop={e=>{e.preventDefault();const raw=e.dataTransfer.getData('text/word-tile');if(!raw.startsWith('board:')||disabled||exchange)return;const cell=Number(raw.slice(6));if(!Number.isInteger(cell))return;returnToRack(cell);}}>{order.map(i=><button key={i} disabled={disabled||(used.has(i)&&(!selectedDraft||exchange))} aria-pressed={exchange?swaps.includes(i):selected===i} aria-label={used.has(i)?'Empty rack slot '+(i+1)+(selectedDraft&&!disabled&&!exchange?', return selected tile':''):'Tile '+(i+1)+': '+(state.rack[i]==='?'?'★ 0 points, blank':state.rack[i]+' '+values[state.rack[i]]+' points')} draggable={!disabled&&!used.has(i)&&!exchange} onDragStart={e=>e.dataTransfer.setData('text/word-tile','rack:'+i)}
   onClick={()=>chooseRack(i)}>{used.has(i)?<span className="wt-placeholder"/>:<Tile letter={state.rack[i]}/>}</button>)}</div>
  {blank!==null&&<div ref={picker} className="wt-blank-picker" role="group" aria-label="Choose blank letter" onKeyDown={e=>{if(e.key==='Escape'){e.stopPropagation();setBlank(null);}}}>{'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(letter=><button key={letter} disabled={disabled} onClick={()=>put(blank.cell,blank.slot,letter)}>{letter}</button>)}<button onClick={()=>setBlank(null)}>Cancel</button></div>}
  {/* The result dialog announces the outcome, so this line stays quiet then. */}
  <div id={feedback} className="wt-feedback" aria-live={over?'off':'polite'}>{over?status??'Game complete':blank?'Choose a letter for the blank tile.':exchange?'Select up to '+state.remaining+' tiles. An exchange uses your turn.':disabled?status??'Waiting for the next turn':draft.length?preview.error??preview.words.join(' + ')+' · '+preview.score+' points':selected!==null?'Choose a square to place or replace a tile':sourceCell!==null?(draft.some(p=>p.cell===sourceCell)?'Move to a square, or swap with a rack tile.':'Choose a rack tile to place here'):state.moves===0?'Start a word across the center star.':'Your turn. Build a connected word.'}</div>
  <div className="wt-controls">
   {next}{!over&&<>
   <button className="play" aria-describedby={feedback} disabled={disabled||(exchange?!swaps.length||swaps.length>state.remaining:!!preview.error)} onClick={()=>submit(exchange?{kind:'exchange',slots:swaps}:{kind:'place',placements:draft})}>{exchange?'Exchange '+swaps.length:'Play'+(preview.error?'':' · '+preview.score+' pts')}</button>
   <button disabled={disabled||(!draft.length&&!exchange&&selected===null)} onClick={clear}>{exchange?'Cancel':'Recall'}</button>
   <button disabled={disabled||exchange} onClick={()=>setOrder(old=>shuffle(old))}>Shuffle</button>
   <button disabled={disabled||exchange||state.remaining===0} onClick={()=>{clear();setExchange(true);}}>Exchange</button>
   <PassButton key={state.moves} disabled={disabled||exchange} pass={()=>submit({kind:'pass'})}/>
   </>}
   <button type="button" className="wt-zoom" aria-pressed={zoom} aria-label="Zoom board" onClick={()=>setZoom(!zoom)}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="10" cy="10" r="7"/><path d={'M15.5 15.5 21 21M7 10h6'+(zoom?'':'M10 7v6')}/></svg></button>
  </div>
  {last&&<p className="wt-last" role="status">{last.seat===seat?'You':names[last.seat-1]??'Opponent'} {last.kind==='place'?'played '+last.words.join(', ')+' for '+last.score+' points':last.kind==='pass'?'passed':'exchanged tiles'}.</p>}
  <div className="wt-legend">{Object.entries(bonusNames).map(([short,label])=><span key={short}><i className={short.toLowerCase()}>{short}</i>{label.replace('Double','2×').replace('Triple','3×')}</span>)}<span><i className="wt-key draft"/>Draft</span><span><i className="wt-key last"/>Last played</span></div>
 </div>;
}
type Difficulty='easy'|'normal'|'hard';
type Solo=State&{difficulty:Difficulty;draft?:Placement[]};
export function WordTiles(){
 const [s,set]=usePersistentState<Solo>('arcade:word-tiles:v1',()=>({...start(),difficulty:'normal',draft:[]})),blocked=useContext(SaveBlocked);
 useEffect(()=>{if(s.turn!==2||s.outcome!==null||blocked)return;
  let worker:Worker|undefined;
  const timer=setTimeout(()=>{worker=new Worker(new URL('./computer.worker.ts',import.meta.url),{type:'module'});worker.onmessage=e=>set(old=>old===s?{...(play(old,e.data)??play(old,{kind:'pass'})!),difficulty:old.difficulty,draft:[]}:old);worker.onerror=()=>set(old=>old===s?{...play(old,{kind:'pass'})!,difficulty:old.difficulty,draft:[]}:old);worker.postMessage(s);},computerDelay(320));
  return()=>{clearTimeout(timer);worker?.terminate();};
 },[s,set,blocked]);
 const result=s.outcome===null?null:s.outcome==='draw'?'Draw':s.outcome===1?'You win!':'Computer wins';
 return <main className="arc-game wt-solo">
  <GameSetupChoice label="Difficulty" value={s.difficulty} options={[{value:'easy',label:'Easy'},{value:'normal',label:'Normal'},{value:'hard',label:'Hard'}]} onChange={difficulty=>set(old=>({...old,difficulty}))}/>
  <LearningTip tip={()=>'Look for a connected word that covers a premium square while keeping useful letters for your next turn.'}/>
  {s.turn===2&&s.outcome===null&&<Thinking/>}
  <WordTilesBoard state={playerView(s,1)} seat={1} names={['You','Computer']} draft={s.draft??[]} onDraftChange={draft=>set(old=>({...old,draft}))} disabled={blocked||s.turn!==1||s.outcome!==null} submit={action=>set(old=>{const next=play(old,action);return next?{...next,difficulty:old.difficulty,draft:[]}:old;})}
   status={result??undefined} next={<GameAction inProgress={s.moves>0} result={result} detail={s.scores.join(' – ')} victory={s.outcome===1} className="play" onClick={()=>set(old=>({...start(),difficulty:old.difficulty,draft:[]}))}>New game</GameAction>}/>
 </main>;
}
