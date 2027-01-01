import {useEffect,useState,type ReactNode} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {clear,layout,lift,names,place,randomize,rotate,siteOf,sizes,unplaced,type Arranging,type Direction} from './engine';

const at=(i:number)=>[Math.floor(i/10)+1,i%10+1];
export const spot=(i:number)=>{const [row,column]=at(i);return `row ${row}, column ${column}`;};

type Square={name:string;className?:string;content?:ReactNode;disabled?:boolean};
/** Ten by ten squares and one tab stop. `outlined` says which ships may be drawn as one shape. */
export function Grid({label,ships,outlined,square,onSquare,takeFocus}:{
  label:string;ships:number[];outlined:(id:number)=>boolean;square:(i:number)=>Square;
  onSquare?:(i:number)=>void;takeFocus?:boolean;
}){
  const focus=useBoardFocus(0);
  useEffect(()=>{if(takeFocus)focus.restart();},[]);
  const joined=(i:number,next:number,inside:boolean)=>inside&&ships[i]>=0&&ships[next]===ships[i]&&outlined(ships[i]);
  return <div ref={focus.board} className="ex-fleet-grid" role="group" aria-label={label+'. Use the arrow keys to move between squares.'}>
    {ships.map((_,i)=>{
      const {name,className,content,disabled}=square(i);
      const shape=[joined(i,i-10,i>=10)&&'up',joined(i,i+10,i<90)&&'down',joined(i,i-1,i%10>0)&&'left',joined(i,i+1,i%10<9)&&'right'];
      return <button type="button" key={i} aria-label={`Row ${at(i).join(' column ')}, ${name}`}
        className={[className,...shape].filter(Boolean).join(' ')} {...focus.square(i)} aria-disabled={disabled||undefined}
        onClick={()=>{focus.setActive(i);if(!disabled)onSquare?.(i);}}>{content}</button>;
    })}
  </div>;
}

export function Placement<S extends Arranging>({game,mine,setGame,onReady,takeFocus,locked}:{
  game:S;mine:number[];setGame:(change:(old:S)=>S)=>void;onReady:()=>void;takeFocus?:boolean;
  /** Ready cannot be used for a moment. */
  locked?:boolean;
}){
  const waiting=unplaced(mine);
  const [picked,setPicked]=useState(()=>waiting[0]??0);
  const [direction,setDirection]=useState<Direction>('across');
  const [note,setNote]=useState('');
  // What just changed, for screen readers; everyone else sees it on the board.
  const [news,setNews]=useState('');
  const [adjusting,setAdjusting]=useState(false);
  const site=siteOf(mine,picked);
  const done=!waiting.length&&!adjusting;
  const pick=(id:number,adjust=false)=>{setPicked(id);setNote('');setNews('');setAdjusting(adjust);};
  const where=(state:S,id:number)=>{
    const found=siteOf(layout(state)??[],id);
    return found?`The ${names[id]} is ${found.direction} from ${spot(found.bow)}. `:'';
  };

  function put(square:number){
    const ship=mine[square];
    if(ship>=0){pick(ship,true);return;}
    const heading=site?.direction??direction;
    const next=place(game,picked,square,heading);
    if(!next){setNote(`No room for the ${names[picked]} there.`);setNews(`Not ${heading} from ${spot(square)}. `);return;}
    setGame(old=>old===game?next:old);
    // Moving a ship keeps it selected; placing one goes on to the next.
    pick(site?picked:unplaced(layout(next)??[])[0]??picked);
    setNews(where(next,picked));
  }
  function turn(){
    if(!site){setDirection(old=>old==='across'?'down':'across');setNote('');setNews('');return;}
    const next=rotate(game,picked);
    if(next)setGame(old=>old===game?next:old);
    setNote(next?'':`No room to rotate the ${names[picked]}.`);
    if(next)setNews(where(next,picked));
  }
  const status=note||(done?'All ships placed. Press Ready.'
    :site?`Move or rotate the ${names[picked]}.`:`Place the ${names[picked]} ${direction}.`);

  return <div className="fleet-placement">
    <h2>Place your fleet</h2>
    <Grid label="Your fleet" ships={mine} outlined={()=>true} takeFocus={takeFocus} onSquare={put} square={i=>{
      const id=mine[i];
      return {name:id<0?'water':`your ${names[id]}${id===picked?', selected':''}`,className:id<0?'':'ship'+(id===picked?' picked':'')};
    }}/>
    <div className="fleet-ships" role="group" aria-label="Ships">
      {sizes.map((size,id)=><button type="button" key={id} aria-pressed={id===picked} onClick={()=>pick(id,true)}
        aria-label={`${names[id]}, ${size} squares, ${waiting.includes(id)?'not placed':'placed'}`}>
        <span className="hull">{Array.from({length:size},(_,i)=><i key={i}/>)}</span>
        <span aria-hidden="true">{waiting.includes(id)?size:'✓'}</span>
      </button>)}
    </div>
    <div className="fleet-tools" role="group" aria-label="Arrange ships">
      <button type="button" className="arc-secondary" onClick={turn}>Rotate</button>
      <button type="button" className="arc-secondary" aria-disabled={!site||undefined} onClick={()=>{if(site){setGame(old=>lift(old,picked));setDirection(site.direction);setNote('');setNews('');}}}>Remove</button>
      <button type="button" className="arc-secondary" onClick={()=>{const next=randomize(game);setGame(old=>old===game?next:old);pick(picked);setNews(where(next,picked));}}>Randomize</button>
      <button type="button" className="arc-secondary" aria-disabled={waiting.length===sizes.length||undefined} onClick={()=>{setGame(clear);pick(0);}}>Clear</button>
    </div>
    <button type="button" className="play arc-action fleet-ready" disabled={waiting.length>0} aria-disabled={locked||undefined} onClick={()=>{if(!locked)onReady();}}>Ready</button>
    <div className="arc-message" aria-live="polite"><span className="sr-only">{news}</span>{status}</div>
  </div>;
}
