import {useConfirm} from '../../components/confirm';
import {useEffect,useMemo,useRef,useState,useContext} from 'react';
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
export function WordTilesBoard({state,seat,names,disabled,submit,draft:providedDraft,onDraftChange}:{state:PlayerView;seat:number;names:string[];disabled:boolean;submit:(action:Action)=>void;draft?:Placement[];onDraftChange?:(draft:Placement[])=>void}){
 const ask=useConfirm();
 const [localDraft,setLocalDraft]=useState<Placement[]>([]),[selected,select]=useState<number|null>(null),[sourceCell,setSourceCell]=useState<number|null>(null),[exchange,setExchange]=useState(false),[swaps,setSwaps]=useState<number[]>([]),[blank,setBlank]=useState<{cell:number;slot:number}|null>(null),[focus,setFocus]=useState(CENTER);
 const draft=providedDraft??localDraft;
 const setDraft=(update:Placement[]|((previous:Placement[])=>Placement[]))=>{
  const next=typeof update==='function'?update(draft):update;
  if(onDraftChange)onDraftChange(next);else setLocalDraft(next);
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
 const send=(action:Action)=>submit(action);
 const latest=useRef({disabled,moves:state.moves,submit});
 latest.current={disabled,moves:state.moves,submit};
 const pass=async()=>{
  if(!await ask('Pass this turn?','Pass turn'))return;
  // Another device can play this turn while the question is open.
  if(!latest.current.disabled&&latest.current.moves===state.moves)latest.current.submit({kind:'pass'});
 };
 const last=state.last;
 return <div className="wt-game">
  <div className="wt-scorebar">{[1,2].map(s=><div key={s} className={'wt-player'+(state.turn===s&&state.outcome===null?' current':'')}>
   <span>{s===seat?'You':names[s-1]??'Friend'}</span><strong>{state.scores[s-1]}</strong><small>{state.outcome===null&&state.turn===s?'● Turn':'Score'}</small>
  </div>)}<div className="wt-bag"><span>Bag</span><strong>{state.remaining}</strong><small>tiles left</small></div></div>
  <div className="wt-board" role="group" aria-label="Word Tiles board" onKeyDown={e=>{
   const steps:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-SIZE,ArrowDown:SIZE};if(!(e.key in steps))return;
   e.preventDefault();const i=Math.max(0,Math.min(SIZE*SIZE-1,focus+steps[e.key]));setFocus(i);(e.currentTarget.querySelector('[data-cell="'+i+'"]') as HTMLElement)?.focus();
  }}>
  {state.board.map((tile,i)=>{const placed=draft.find(p=>p.cell===i),bonus=premium(i),isLast=last?.cells.includes(i);
   return <button type="button" key={i} data-cell={i} tabIndex={i===focus?0:-1} onFocus={()=>setFocus(i)} className={'wt-cell '+bonus.toLowerCase()+(placed?' draft':'')+(sourceCell===i?' selected-draft':'')+(isLast?' last':'')} aria-label={'Row '+(Math.floor(i/SIZE)+1)+', column '+(i%SIZE+1)+': '+(tile?tile.letter+' '+(tile.blank?0:values[tile.letter])+' points'+(tile.blank?' blank':''):placed?placed.letter+' '+(state.rack[placed.slot]==='?'?0:values[placed.letter])+' points, draft':i===CENTER?'★ center star, double word':bonus?bonus+' '+bonusNames[bonus]:'empty')} aria-pressed={sourceCell===i} aria-disabled={disabled||!!tile||exchange} onClick={()=>choose(i)}
    onDragOver={e=>{if(!disabled&&!tile&&!exchange)e.preventDefault();}} onDrop={e=>{e.preventDefault();const raw=e.dataTransfer.getData('text/word-tile');const [kind,number]=raw.split(':');const n=Number(number);if(!Number.isInteger(n))return;if(kind==='rack'&&n>=0&&n<state.rack.length)put(i,n);else if(kind==='board')move(n,i);}} draggable={!!placed&&!disabled&&!exchange} onDragStart={e=>{if(!placed||disabled||exchange){e.preventDefault();return;}e.dataTransfer.setData('text/word-tile','board:'+i);}}>
    {tile?<Tile {...tile}/>:placed?<Tile letter={placed.letter} blank={state.rack[placed.slot]==='?'}/>:i===CENTER?'★':bonus}</button>;
  })}
  </div>
  <div className="wt-legend">{Object.entries(bonusNames).map(([short,label])=><span key={short}><i className={short.toLowerCase()}>{short}</i>{label.replace('Double','2×').replace('Triple','3×')}</span>)}</div>
  <div className="wt-rack-header"><strong>{exchange?'Choose tiles to exchange':'Your rack'}</strong><span>{state.opponentCount} opponent tiles</span></div>
  <div className="wt-rack" role="group" aria-label="Your tiles" onDragOver={e=>{if(!disabled&&!exchange)e.preventDefault();}} onDrop={e=>{e.preventDefault();const raw=e.dataTransfer.getData('text/word-tile');if(!raw.startsWith('board:')||disabled||exchange)return;const cell=Number(raw.slice(6));if(!Number.isInteger(cell))return;returnToRack(cell);}}>{order.map(i=><button key={i} disabled={disabled||(used.has(i)&&(!selectedDraft||exchange))} aria-pressed={exchange?swaps.includes(i):selected===i} aria-label={used.has(i)?'Empty rack slot '+(i+1)+(selectedDraft&&!disabled&&!exchange?', return selected tile':''):'Tile '+(i+1)+': '+(state.rack[i]==='?'?'★ 0 points, blank':state.rack[i]+' '+values[state.rack[i]]+' points')} draggable={!disabled&&!used.has(i)&&!exchange} onDragStart={e=>e.dataTransfer.setData('text/word-tile','rack:'+i)}
   onClick={()=>chooseRack(i)}>{used.has(i)?<span className="wt-placeholder"/>:<Tile letter={state.rack[i]}/>}</button>)}</div>
  {blank!==null&&<div className="wt-blank-picker" role="group" aria-label="Choose blank letter">{'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(letter=><button key={letter} disabled={disabled} onClick={()=>put(blank.cell,blank.slot,letter)}>{letter}</button>)}<button onClick={()=>setBlank(null)}>Cancel</button></div>}
  <div className="wt-controls">
   <button className="play" disabled={disabled||(exchange?!swaps.length||swaps.length>state.remaining:!!preview.error)} onClick={()=>send(exchange?{kind:'exchange',slots:swaps}:{kind:'place',placements:draft})}>{exchange?'Exchange '+swaps.length:'Play'+(preview.error?'':' · '+preview.score+' pts')}</button>
   <button disabled={disabled||(!draft.length&&!exchange&&selected===null)} onClick={clear}>{exchange?'Cancel':'Recall'}</button>
   <button disabled={disabled||exchange} onClick={()=>setOrder(old=>shuffle(old))}>Shuffle</button>
   <button disabled={disabled||exchange||state.remaining===0} onClick={()=>{clear();setExchange(true);}}>Exchange</button>
   <button disabled={disabled||exchange} onClick={()=>void pass()}>Pass</button>
  </div>
  <div className="wt-feedback" aria-live="polite">{state.outcome!==null?'Game complete':exchange?'Select up to '+state.remaining+' tiles. An exchange uses your turn.':disabled?'Waiting for the next turn':draft.length?preview.error??preview.words.join(' + ')+' · '+preview.score+' points':selected!==null?'Choose a square to place or replace a tile':sourceCell!==null?(draft.some(p=>p.cell===sourceCell)?'Choose another square to move, or a rack tile to replace this tile':'Choose a rack tile to place here'):state.moves===0?'Start a word across the center star.':'Select a tile to build a connected word.'}</div>
  {last&&<p className="wt-last">{last.seat===seat?'You':names[last.seat-1]??'Opponent'} {last.kind==='place'?'played '+last.words.join(', ')+' for '+last.score+' points':last.kind==='pass'?'passed':'exchanged tiles'}.</p>}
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
 return <main className="arc-game wt-solo">
  <GameSetupChoice label="Difficulty" value={s.difficulty} options={[{value:'easy',label:'Easy'},{value:'normal',label:'Normal'},{value:'hard',label:'Hard'}]} onChange={difficulty=>set(old=>({...old,difficulty}))}/>
  <LearningTip tip={()=>'Look for a connected word that covers a premium square while keeping useful letters for your next turn.'}/>
  {s.turn===2&&s.outcome===null&&<Thinking/>}
  <WordTilesBoard key={s.moves+':'+s.outcome} state={playerView(s,1)} seat={1} names={['You','Computer']} draft={s.draft??[]} onDraftChange={draft=>set(old=>({...old,draft}))} disabled={blocked||s.turn!==1||s.outcome!==null} submit={action=>set(old=>{const next=play(old,action);return next?{...next,difficulty:old.difficulty,draft:[]}:old;})}/>
  <GameAction inProgress={s.moves>0} result={s.outcome===null?null:s.outcome==='draw'?'Draw':s.outcome===1?'You win!':'Computer wins'} detail={s.scores.join(' – ')} victory={s.outcome===1} className="play" onClick={()=>set(old=>({...start(),difficulty:old.difficulty,draft:[]}))}>New game</GameAction>
 </main>;
}
