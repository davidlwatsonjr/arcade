import {fleet as randomFleet,fleetOf,names,put,remaining,shoot,siteOf,sizes,sunk,unplaced,water,type Direction,type Fleet} from '../../../server/src/battleship/engine.mjs';
// The rules are shared with matches. This file adds the solo turns, texts, record and computer player.
export {names,remaining,seenBy,siteOf,sizes,sunk,unplaced} from '../../../server/src/battleship/engine.mjs';
export type {Direction,Fleet,Seen} from '../../../server/src/battleship/engine.mjs';

export type Side=0|1;
export type State={
  fleets:[Fleet,Fleet];turn:Side;winner:Side|null;record:[number,number];message:string;shots:number;
  /** Your unfinished layout, while you arrange your fleet. Older saves have none. Meanwhile `fleets`
   * holds a complete random game, so a device on an older version can still open the save and play it. */
  placing?:number[];
};
/** The part of a game that placing ships needs, so a match can use it too. */
export type Arranging=Pick<State,'winner'|'shots'|'placing'>;
/** An empty board to place a fleet on, outside a solo game. */
export const arranging=():Arranging=>({winner:null,shots:0,placing:water()});
export const fleet=(random:()=>number=Math.random):Fleet=>randomFleet(random);

/** A game with both fleets placed at random. */
export const start=(record:[number,number]=[0,0]):State=>({fleets:[fleet(),fleet()],turn:0,winner:null,record,message:'Fire at a square in enemy waters.',shots:0});
/** A new game, with your own fleet still to place. */
export const fresh=(record?:[number,number]):State=>({...start(record),placing:water()});
/** The layout to arrange, or null once play has begun, here or on an older version. */
export const layout=(s:Arranging):number[]|null=>s.winner===null&&s.shots===0&&s.placing||null;

const arrange=<S extends Arranging>(s:S,change:(ships:number[])=>number[]):S=>{const ships=layout(s);return ships?{...s,placing:change(ships)}:s;};
/** Places or moves one ship, or returns null when it does not fit there. */
export function place<S extends Arranging>(s:S,id:number,bow:number,direction:Direction):S|null{
  const ships=layout(s),next=ships&&put(ships,id,bow,direction);
  return next&&arrange(s,()=>next);
}
/** Turns a ship about its first square, sliding it back onto the board when needed. */
export function rotate<S extends Arranging>(s:S,id:number):S|null{
  const ships=layout(s),site=ships&&siteOf(ships,id);
  if(!site)return null;
  const down=site.direction==='across',room=10-sizes[id];
  const row=Math.floor(site.bow/10),column=site.bow%10;
  return place(s,id,down?Math.min(row,room)*10+column:row*10+Math.min(column,room),down?'down':'across');
}
export const lift=<S extends Arranging>(s:S,id:number):S=>arrange(s,ships=>ships.map(ship=>ship===id?-1:ship));
export const clear=<S extends Arranging>(s:S):S=>arrange(s,water);
export const randomize=<S extends Arranging>(s:S):S=>arrange(s,()=>fleet().ships);
export function ready(s:State):State{
  const ships=layout(s);
  if(!ships||unplaced(ships).length)return s;
  const {placing:_,...game}=s;
  return {...game,fleets:[fleetOf(ships),s.fleets[1]]};
}

export function fire(s:State,target:number):State{
  const enemy=(1-s.turn) as Side,yours=s.turn===0;
  const hit=layout(s)||s.winner!==null?null:shoot(s.fleets[enemy],target);
  if(!hit)return s;
  const fleets:[Fleet,Fleet]=yours?[s.fleets[0],hit]:[hit,s.fleets[1]];
  const id=hit.ships[target],win=remaining(hit)===0;
  const record:[number,number]=[...s.record];
  if(win)record[s.turn]++;
  const message=win?(yours?'You sank the entire enemy fleet!':'Computer sank your entire fleet.')
    :id<0?(yours?'You missed.':'Computer missed.')
    :sunk(hit,id)?(yours?`You sank the ${names[id]}!`:`Computer sank your ${names[id]}.`)
    :yours?'You hit a ship!':`Computer hit your ${names[id]}.`;
  return {...s,fleets,winner:win?s.turn:null,turn:win?s.turn:enemy,record,shots:s.shots+1,message};
}

/** Untried squares worth a shot, judged only from hits, misses and sunk ships. */
export function targets(f:Fleet):number[]{
  const hunt=new Set<number>();
  f.shots.forEach((shot,i)=>{
    if(!shot||f.ships[i]<0||sunk(f,f.ships[i]))return;
    const row=Math.floor(i/10),column=i%10;
    for(const [dr,dc] of [[-1,0],[1,0],[0,-1],[0,1]]){
      const y=row+dr,x=column+dc;
      if(y>=0&&y<10&&x>=0&&x<10&&!f.shots[y*10+x])hunt.add(y*10+x);
    }
  });
  if(hunt.size)return [...hunt];
  const open=f.shots.flatMap((shot,i)=>shot?[]:[i]);
  const checkered=open.filter(i=>(Math.floor(i/10)+i%10)%2===0);
  return checkered.length?checkered:open;
}
export function computer(s:State,random=Math.random):State{
  if(layout(s)||s.turn!==1||s.winner!==null)return s;
  const pool=targets(s.fleets[0]);
  return pool.length?fire(s,pool[Math.floor(random()*pool.length)]):s;
}
