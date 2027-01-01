import {useEffect,useState} from 'react';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {arranging,layout,names as shipNames,place,remaining,seenBy,siteOf,sizes,type Seen} from './engine';
import type {Action,View} from '../../../server/src/battleship/match.mjs';
import {Placement} from './Placement';
import {FleetKey,Fleets,Waters,type FleetView} from './Waters';
import './style.css';

const unseen:Seen[]=Array(100).fill(null);
const ships=(n:number)=>n+(n===1?' ship':' ships');

/** The unfinished layout of this match, kept in this tab so a refresh does not lose it. */
function kept(key:string){
  let layout=arranging();
  try{
    const saved:unknown=JSON.parse(sessionStorage.getItem(key)??'null');
    if(Array.isArray(saved)&&saved.length===100)sizes.forEach((_,id)=>{
      const site=siteOf(saved,id);
      if(site)layout=place(layout,id,site.bow,site.direction)??layout;
    });
  }catch{/* start empty */}
  return layout;
}

export default function BattleshipMatchBoard({id,view,seat,names,canAct,over,submit,status,next}:MatchBoardProps<View,Action>){
  const {own,enemy}=view,other=3-seat,opponent=names[other-1];
  // The layout stays on this device until Ready sends it.
  const key=`arcade:battleship-layout:${id}:${seat}`,placing=!own&&!over;
  const [draft,setDraft]=useState(()=>kept(key));
  useEffect(()=>{
    try{
      if(placing)sessionStorage.setItem(key,JSON.stringify(layout(draft)));
      else sessionStorage.removeItem(key);
    }catch{/* private browsing: the layout lasts until a refresh */}
  },[key,placing,draft]);
  const [shown,setShown]=useState<FleetView>('enemy');
  // Ready disappears when it is used, and the board takes its focus.
  const [sent,setSent]=useState(false);
  const position=JSON.stringify(view);

  function shot(){
    const shooter=view.result??3-view.turn,yours=shooter===seat;
    const cell=yours?enemy?.last:own?.last;
    if(cell===undefined||cell===null)return null;
    const seen=yours?enemy!.squares[cell]:seenBy(own!)[cell],who=yours?'You':opponent;
    if(seen==='miss')return `${who} missed`;
    if(typeof seen==='number')return `${who} sank ${yours?'the':'your'} ${shipNames[seen]}`;
    return yours?'You hit a ship':`${who} hit your ${shipNames[own!.ships[cell]]}`;
  }

  if(placing)return <div className="battleship-game battleship-match">
    <Placement mine={layout(draft)!} game={draft} setGame={setDraft} locked={!canAct} onReady={()=>{
      setSent(true);
      void submit({kind:'place',ships:sizes.map((_,id)=>siteOf(layout(draft)!,id)!)});
    }}/>
    <MatchMessage position={position} status={canAct?undefined:status} over={over}>
      {canAct?view.ready[other-1]?`${opponent} is ready.`:`${opponent} is placing ships too.`:status+'.'}
    </MatchMessage>
  </div>;

  const down=new Set(enemy?.squares.filter(seen=>typeof seen==='number')).size;
  const text=over?[shot(),status]
    :!enemy?[`Your fleet is ready. ${opponent} is placing ships`,status]
    // Sending or offline on your own turn: the last shot was already told.
    :[canAct||view.turn!==seat?shot():null,canAct&&!shot()?'Fire at a square in enemy waters':null,status];
  return <div className="battleship-game battleship-match">
    {(own||enemy)&&<>
      <Fleets view={shown} setView={setShown} enemyLeft={ships(sizes.length-down)} ownLeft={ships(own?remaining(own):sizes.length)}
        enemy={<Waters squares={enemy?.squares??unseen} ships={enemy?.ships} last={enemy?.last} takeFocus={sent}
          onFire={canAct&&enemy?cell=>void submit({kind:'fire',cell}):undefined}/>}
        own={<Waters own squares={own?seenBy(own):unseen} ships={own?.ships} last={own?.last}/>}/>
    </>}
    <MatchMessage position={position} status={canAct?undefined:status} over={over}>{text.filter(Boolean).join('. ')}.</MatchMessage>
    {next(view.result&&shot()||undefined)}
    {(own||enemy)&&<FleetKey/>}
  </div>;
}
