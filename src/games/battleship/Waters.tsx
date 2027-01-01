import type {ReactNode} from 'react';
import {names,type Seen} from './engine';
import {Grid} from './Placement';

const mark={hit:'✕',sunk:'◆',miss:'•'};
export type FleetView='enemy'|'own';

/** One fleet's water, as far as the viewer knows it. Without `ships`, only the ships that are down show. */
export function Waters({squares,ships,last,own,takeFocus,onFire}:{
  squares:readonly Seen[];ships?:number[];last?:number|null;own?:boolean;takeFocus?:boolean;onFire?:(square:number)=>void;
}){
  const known=ships??squares.map(seen=>typeof seen==='number'?seen:-1);
  return <Grid label={own?'Your fleet':'Enemy waters'} ships={known} outlined={()=>true} takeFocus={takeFocus}
    square={i=>{
      const id=known[i],seen=squares[i],result=typeof seen==='number'?'sunk':seen;
      const words=[!result?(id>=0?(own?'your ':'')+names[id]:own?'water':'unfired')
        :result==='miss'?'miss':id>=0?`${names[id]} ${result}`:'hit',last===i&&'last shot'];
      return {
        name:words.filter(Boolean).join(', '),
        className:[id>=0&&(own||!result)&&'ship',result,last===i&&'last'].filter(Boolean).join(' '),
        content:result&&mark[result],
        disabled:!onFire||result!==null,
      };
    }} onSquare={onFire}/>;
}

/** Both fleets: side by side on wide screens, and the chosen one on narrow ones. */
export function Fleets({view,setView,enemyLeft,ownLeft,enemy,own}:{
  view:FleetView;setView:(view:FleetView)=>void;enemyLeft:string;ownLeft:string;enemy:ReactNode;own:ReactNode;
}){
  return <>
    <div className="fleet-switch" role="group" aria-label="Fleet view">
      <button type="button" aria-pressed={view==='enemy'} onClick={()=>setView('enemy')}>Enemy waters <small>{enemyLeft}</small></button>
      <button type="button" aria-pressed={view==='own'} onClick={()=>setView('own')}>Your fleet <small>{ownLeft}</small></button>
    </div>
    <div className="ex-fleets" data-view={view}>
      <section className="enemy-fleet"><h2>Enemy waters · {enemyLeft} left</h2>{enemy}</section>
      <section className="own-fleet"><h2>Your fleet · {ownLeft} left</h2>{own}</section>
    </div>
  </>;
}

export const FleetKey=()=><div className="fleet-key" aria-hidden="true"><span>{mark.miss} Miss</span><span>{mark.hit} Hit</span><span>{mark.sunk} Sunk</span><span><i/> Last shot</span></div>;
