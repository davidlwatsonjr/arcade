export type Side=0|1;
/** `last` is the latest shot at this fleet. Older saves have none. */
export type Fleet={ships:number[];shots:boolean[];last?:number};
export type State={
  fleets:[Fleet,Fleet];turn:Side;winner:Side|null;record:[number,number];message:string;shots:number;
  /** Your unfinished layout, while you arrange your fleet. Older saves have none. Meanwhile `fleets`
   * holds a complete random game, so a device on an older version can still open the save and play it. */
  placing?:number[];
};
export type Direction='across'|'down';

export const sizes=[5,4,3,3,2];
export const names=['carrier','battleship','cruiser','submarine','destroyer'];
const water=():number[]=>Array(100).fill(-1);
const fleetOf=(ships:number[]):Fleet=>({ships,shots:Array(100).fill(false)});

/** The squares a ship covers from its first square, or null when it leaves the board. */
function squares(id:number,bow:number,direction:Direction):number[]|null{
  const row=Math.floor(bow/10),column=bow%10,size=sizes[id];
  if(bow<0||bow>=100||(direction==='across'?column:row)+size>10)return null;
  return Array.from({length:size},(_,i)=>bow+i*(direction==='across'?1:10));
}
function put(ships:number[],id:number,bow:number,direction:Direction):number[]|null{
  const site=squares(id,bow,direction);
  if(!site||site.some(i=>ships[i]!==-1&&ships[i]!==id))return null;
  const next=ships.map(ship=>ship===id?-1:ship);
  site.forEach(i=>{next[i]=id;});
  return next;
}
export function fleet(random=Math.random):Fleet{
  let ships=water();
  sizes.forEach((_,id)=>{
    for(let t=0;t<2000;t++){
      const direction=random()<.5?'across':'down',row=Math.floor(random()*10),column=Math.floor(random()*10);
      const next=put(ships,id,row*10+column,direction);
      if(next){ships=next;return;}
    }
    throw Error('Unable to place fleet');
  });
  return fleetOf(ships);
}

/** A game with both fleets placed at random. */
export const start=(record:[number,number]=[0,0]):State=>({fleets:[fleet(),fleet()],turn:0,winner:null,record,message:'Fire at a square in enemy waters.',shots:0});
/** A new game, with your own fleet still to place. */
export const fresh=(record?:[number,number]):State=>({...start(record),placing:water()});
/** The layout to arrange, or null once play has begun, here or on an older version. */
export const layout=(s:State):number[]|null=>s.winner===null&&s.shots===0&&s.placing||null;

export const unplaced=(ships:number[])=>sizes.flatMap((_,id)=>ships.includes(id)?[]:[id]);
export function siteOf(ships:number[],id:number):{bow:number;direction:Direction}|null{
  const bow=ships.indexOf(id);
  return bow<0?null:{bow,direction:bow%10<9&&ships[bow+1]===id?'across':'down'};
}
const arrange=(s:State,change:(ships:number[])=>number[]):State=>{const ships=layout(s);return ships?{...s,placing:change(ships)}:s;};
/** Places or moves one ship, or returns null when it does not fit there. */
export function place(s:State,id:number,bow:number,direction:Direction):State|null{
  const ships=layout(s),next=ships&&put(ships,id,bow,direction);
  return next&&arrange(s,()=>next);
}
/** Turns a ship about its first square, sliding it back onto the board when needed. */
export function rotate(s:State,id:number):State|null{
  const ships=layout(s),site=ships&&siteOf(ships,id);
  if(!site)return null;
  const down=site.direction==='across',room=10-sizes[id];
  const row=Math.floor(site.bow/10),column=site.bow%10;
  return place(s,id,down?Math.min(row,room)*10+column:row*10+Math.min(column,room),down?'down':'across');
}
export const lift=(s:State,id:number):State=>arrange(s,ships=>ships.map(ship=>ship===id?-1:ship));
export const clear=(s:State):State=>arrange(s,water);
export const randomize=(s:State):State=>arrange(s,()=>fleet().ships);
export function ready(s:State):State{
  const ships=layout(s);
  if(!ships||unplaced(ships).length)return s;
  const {placing:_,...game}=s;
  return {...game,fleets:[fleetOf(ships),s.fleets[1]]};
}

export const sunk=(f:Fleet,id:number):boolean=>id>=0&&f.ships.every((s,i)=>s!==id||f.shots[i]);
export const remaining=(f:Fleet):number=>sizes.filter((_,id)=>!sunk(f,id)).length;

export function fire(s:State,target:number):State{
  const enemy=(1-s.turn) as Side,yours=s.turn===0;
  if(layout(s)||s.winner!==null||target<0||target>=100||s.fleets[enemy].shots[target])return s;
  const hit={...s.fleets[enemy],shots:s.fleets[enemy].shots.slice(),last:target};
  hit.shots[target]=true;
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
