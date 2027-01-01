import type { useBoardFocus } from '../../hooks/useBoardFocus';
import { names, symbols } from './engine';

/** The grid of tiles. `tiles` has the symbol of each tile that is face up, and null for the others. */
export function MemoryBoard({focus,tiles,open,matched,owner,resting,complete,blocked,onFlip}: {
  focus:ReturnType<typeof useBoardFocus>; tiles:readonly (number|null)[]; open:readonly number[]; matched:(i:number)=>boolean;
  /** Who won a matched tile, when there are two players. */
  owner?:(i:number)=>{name:string; mark:string};
  /** The other tiles step back while a mismatch is shown. */
  resting?:boolean; complete:boolean; blocked:(i:number)=>boolean; onFlip:(i:number)=>void;
}) {
  const missed=open.length===2;
  return <div ref={focus.board} className="memory-board" data-size={tiles.length} data-missed={resting||undefined} data-complete={complete||undefined} role="group" aria-label="Memory board. Use the arrow keys to move between tiles.">
    {tiles.map((value,i)=>{
      const won=matched(i), visible=value!==null, still=won||complete||blocked(i), by=won?owner?.(i):undefined;
      return <button key={i} className="memory-tile" data-face={won?'matched':visible?missed?'missed':'open':'back'} type="button"
        {...focus.square(i)} aria-disabled={still||undefined}
        aria-label={'Tile '+(i+1)+(visible?', '+names[value]+(won?', matched'+(by?' by '+by.name:''):missed?', not a match':''):', face down')}
        onClick={()=>{if(!still)onFlip(i);}}>
        <span aria-hidden="true" className="memory-symbol">{visible?symbols[value]:'✦'}</span>{(won||visible&&missed)&&<span aria-hidden="true" className="memory-tick" data-mark={by?.mark}>{by?null:won?'✓':'✕'}</span>}
      </button>;
    })}
  </div>;
}
