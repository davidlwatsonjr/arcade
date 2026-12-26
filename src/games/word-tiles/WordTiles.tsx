import {useEffect,useMemo,useState,useContext} from 'react';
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
export function WordTilesBoard({state,seat,names,disabled,submit}:{state:PlayerView;seat:number;names:string[];disabled:boolean;submit:(action:Action)=>void}){
 const [draft,setDraft]=useState<Placement[]>([]),[selected,select]=useState<number|null>(null),[exchange,setExchange]=useState(false),[swaps,setSwaps]=useState<number[]>([]),[blank,setBlank]=useState<number|null>(null),[focus,setFocus]=useState(CENTER);
 const [order,setOrder]=useState(()=>state.rack.map((_,i)=>i));
 const used=new Set(draft.map(p=>p.slot)),preview=useMemo(()=>evaluate(state.board,state.rack,draft),[state.board,state.rack,draft]);
 const clear=()=>{setDraft([]);select(null);setBlank(null);setSwaps([]);setExchange(false);};
 const put=(cell:number,slot:number,letter:string)=>{
  if(disabled||exchange||state.board[cell]||draft.some(p=>p.cell===cell)||used.has(slot))return;
  if(letter==='?'){select(slot);setBlank(cell);return;}
  setDraft(old=>[...old,{cell,slot,letter}]);select(null);setBlank(null);
 };
 const choose=(cell:number)=>{
  if(disabled||exchange||state.board[cell])return;
  if(draft.some(p=>p.cell===cell)){setDraft(old=>old.filter(p=>p.cell!==cell));return;}
  if(selected!==null)put(cell,selected,state.rack[selected]);
 };
 const send=(action:Action)=>submit(action);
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
   return <button type="button" key={i} data-cell={i} tabIndex={i===focus?0:-1} onFocus={()=>setFocus(i)} className={'wt-cell '+bonus.toLowerCase()+(placed?' draft':'')+(isLast?' last':'')} aria-label={'Row '+(Math.floor(i/SIZE)+1)+', column '+(i%SIZE+1)+': '+(tile?tile.letter+' '+(tile.blank?0:values[tile.letter])+' points'+(tile.blank?' blank':''):placed?placed.letter+' '+(state.rack[placed.slot]==='?'?0:values[placed.letter])+' points, draft':i===CENTER?'★ center star, double word':bonus?bonus+' '+bonusNames[bonus]:'empty')} aria-disabled={disabled||!!tile||exchange} onClick={()=>choose(i)}
    onDragOver={e=>{if(!disabled&&!tile&&!exchange)e.preventDefault();}} onDrop={e=>{e.preventDefault();const raw=e.dataTransfer.getData('text/word-tile');if(!raw)return;const slot=Number(raw);if(Number.isInteger(slot)&&slot>=0&&slot<state.rack.length)put(i,slot,state.rack[slot]);}}>
    {tile?<Tile {...tile}/>:placed?<Tile letter={placed.letter} blank={state.rack[placed.slot]==='?'}/>:i===CENTER?'★':bonus}</button>;
  })}
  </div>
  <div className="wt-legend">{Object.entries(bonusNames).map(([short,label])=><span key={short}><i className={short.toLowerCase()}>{short}</i>{label.replace('Double','2×').replace('Triple','3×')}</span>)}</div>
  <div className="wt-rack-header"><strong>{exchange?'Choose tiles to exchange':'Your rack'}</strong><span>{state.opponentCount} opponent tiles</span></div>
  <div className="wt-rack" role="group" aria-label="Your tiles">{order.map(i=><button key={i} disabled={disabled||used.has(i)} aria-pressed={exchange?swaps.includes(i):selected===i} aria-label={'Tile '+(i+1)+': '+(state.rack[i]==='?'?'★ 0 points, blank':state.rack[i]+' '+values[state.rack[i]]+' points')} draggable={!disabled&&!used.has(i)&&!exchange} onDragStart={e=>e.dataTransfer.setData('text/word-tile',String(i))}
   onClick={()=>{setBlank(null);if(exchange)setSwaps(old=>old.includes(i)?old.filter(x=>x!==i):[...old,i]);else select(selected===i?null:i);}}>{used.has(i)?<span className="wt-placeholder"/>:<Tile letter={state.rack[i]}/>}</button>)}</div>
  {blank!==null&&selected!==null&&<div className="wt-blank-picker" role="group" aria-label="Choose blank letter">{'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').map(letter=><button key={letter} disabled={disabled} onClick={()=>{setDraft(old=>[...old,{cell:blank,slot:selected,letter}]);setBlank(null);select(null);}}>{letter}</button>)}<button onClick={()=>setBlank(null)}>Cancel</button></div>}
  <div className="wt-controls">
   <button className="play" disabled={disabled||(exchange?!swaps.length||swaps.length>state.remaining:!!preview.error)} onClick={()=>send(exchange?{kind:'exchange',slots:swaps}:{kind:'place',placements:draft})}>{exchange?'Exchange '+swaps.length:'Play'+(preview.error?'':' · '+preview.score+' pts')}</button>
   <button disabled={disabled||(!draft.length&&!exchange&&selected===null)} onClick={clear}>{exchange?'Cancel':'Recall'}</button>
   <button disabled={disabled||exchange} onClick={()=>setOrder(old=>shuffle(old))}>Shuffle</button>
   <button disabled={disabled||exchange||state.remaining===0} onClick={()=>{clear();setExchange(true);}}>Exchange</button>
   <button disabled={disabled||exchange} onClick={()=>{if(window.confirm('Pass this turn?'))send({kind:'pass'});}}>Pass</button>
  </div>
  <div className="wt-feedback" aria-live="polite">{state.outcome!==null?'Game complete':exchange?'Select up to '+state.remaining+' tiles. An exchange uses your turn.':disabled?'Waiting for the next turn':draft.length?preview.error??preview.words.join(' + ')+' · '+preview.score+' points':selected!==null?'Choose an empty square':state.moves===0?'Start a word across the center star.':'Select a tile to build a connected word.'}</div>
  {last&&<p className="wt-last">{last.seat===seat?'You':names[last.seat-1]??'Opponent'} {last.kind==='place'?'played '+last.words.join(', ')+' for '+last.score+' points':last.kind==='pass'?'passed':'exchanged tiles'}.</p>}
 </div>;
}
type Difficulty='easy'|'normal'|'hard';
type Solo=State&{difficulty:Difficulty};
export function WordTiles(){
 const [s,set]=usePersistentState<Solo>('arcade:word-tiles:v1',()=>({...start(),difficulty:'normal'})),blocked=useContext(SaveBlocked);
 useEffect(()=>{if(s.turn!==2||s.outcome!==null||blocked)return;
  let worker:Worker|undefined;
  const timer=setTimeout(()=>{worker=new Worker(new URL('./computer.worker.ts',import.meta.url),{type:'module'});worker.onmessage=e=>set(old=>old===s?{...(play(old,e.data)??play(old,{kind:'pass'})!),difficulty:old.difficulty}:old);worker.onerror=()=>set(old=>old===s?{...play(old,{kind:'pass'})!,difficulty:old.difficulty}:old);worker.postMessage(s);},computerDelay(320));
  return()=>{clearTimeout(timer);worker?.terminate();};
 },[s,set,blocked]);
 return <main className="arc-game wt-solo">
  <GameSetupChoice label="Difficulty" value={s.difficulty} options={[{value:'easy',label:'Easy'},{value:'normal',label:'Normal'},{value:'hard',label:'Hard'}]} onChange={difficulty=>set(old=>({...old,difficulty}))}/>
  <LearningTip tip={()=>'Look for a connected word that covers a premium square while keeping useful letters for your next turn.'}/>
  {s.turn===2&&s.outcome===null&&<Thinking/>}
  <WordTilesBoard key={s.moves+':'+s.outcome} state={playerView(s,1)} seat={1} names={['You','Computer']} disabled={blocked||s.turn!==1||s.outcome!==null} submit={action=>set(old=>{const next=play(old,action);return next?{...next,difficulty:old.difficulty}:old;})}/>
  <GameAction inProgress={s.moves>0} result={s.outcome===null?null:s.outcome==='draw'?'Draw':s.outcome===1?'You win!':'Computer wins'} detail={s.scores.join(' – ')} victory={s.outcome===1} className="play" onClick={()=>set(old=>({...start(),difficulty:old.difficulty}))}>New game</GameAction>
 </main>;
}
