import {describe,expect,it} from 'vitest';
import save from '../../../browser-tests/fixtures/battleship-save.json';
import {clear,computer,fire,fleet,fresh,layout,lift,place,randomize,ready,remaining,rotate,siteOf,sizes,start,sunk,targets,unplaced,type Fleet,type State} from './engine';

const at=(row:number,column:number)=>row*10+column;
const cells=(ships:number[],id:number)=>ships.flatMap((ship,i)=>ship===id?[i]:[]);
const mine=(s:State)=>s.placing!;
/** One ship per row from the left edge: carrier on row 0, destroyer on row 4. The rows touch. */
const lined=()=>sizes.reduce<State>((s,_,id)=>place(s,id,at(id,0),'across')!,fresh());
const seeded=(seed:number)=>()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};

describe('Battleship placement',()=>{
  it('starts with an empty fleet of your own and a hidden computer fleet',()=>{
    const s=fresh([2,1]);
    expect(unplaced(mine(s))).toEqual([0,1,2,3,4]);
    expect(unplaced(s.fleets[1].ships)).toEqual([]);
    expect(s.record).toEqual([2,1]);
  });
  // Each ship against each edge, and one square past it.
  for(const [id,size] of [[0,5],[1,4],[2,3],[3,3],[4,2]])it(`fits a ship of ${size} (ship ${id+1}) against every edge and never past it`,()=>{
    const across=[[at(0,0),at(0,10-size)],[at(9,0),at(9,10-size)]].flat();
    for(const bow of across)expect(cells(mine(place(fresh(),id,bow,'across')!),id)).toEqual(Array.from({length:size},(_,i)=>bow+i));
    const down=[at(0,0),at(10-size,0),at(0,9),at(10-size,9)];
    for(const bow of down)expect(cells(mine(place(fresh(),id,bow,'down')!),id)).toEqual(Array.from({length:size},(_,i)=>bow+i*10));
    for(const row of [0,9])expect(place(fresh(),id,at(row,11-size),'across')).toBeNull();
    for(const column of [0,9])expect(place(fresh(),id,at(11-size,column),'down')).toBeNull();
    expect(place(fresh(),id,-1,'across')).toBeNull();
    expect(place(fresh(),id,100,'down')).toBeNull();
  });
  it('refuses overlap and allows touching',()=>{
    const s=place(fresh(),0,at(4,2),'across')!;
    expect(place(s,1,at(2,4),'down')).toBeNull();
    expect(cells(mine(place(s,1,at(5,2),'across')!),1)).toEqual([52,53,54,55]);
    expect(cells(mine(place(s,4,at(4,7),'across')!),4)).toEqual([47,48]);
  });
  it('moves a ship that is already placed, even onto its own squares',()=>{
    const s=place(place(fresh(),0,at(4,2),'across')!,0,at(4,3),'across')!;
    expect(cells(mine(s),0)).toEqual([43,44,45,46,47]);
  });
  it('rotates a ship about its first square',()=>{
    const s=rotate(place(fresh(),2,at(4,4),'across')!,2)!;
    expect(cells(mine(s),2)).toEqual([44,54,64]);
    expect(siteOf(mine(s),2)).toEqual({bow:44,direction:'down'});
    expect(cells(mine(rotate(s,2)!),2)).toEqual([44,45,46]);
  });
  it('slides a rotated ship back onto the board',()=>{
    expect(cells(mine(rotate(place(fresh(),0,at(9,3),'across')!,0)!),0)).toEqual([53,63,73,83,93]);
    expect(cells(mine(rotate(place(fresh(),0,at(3,9),'down')!,0)!),0)).toEqual([35,36,37,38,39]);
  });
  it('refuses a rotation onto another ship',()=>{
    const s=place(place(fresh(),0,at(0,0),'across')!,1,at(1,0),'across')!;
    expect(rotate(s,0)).toBeNull();
  });
  it('lifts one ship or clears all of them',()=>{
    const s=lined();
    expect(unplaced(mine(lift(s,2)))).toEqual([2]);
    expect(unplaced(mine(clear(s)))).toEqual([0,1,2,3,4]);
    expect(s.fleets[1]).toBe(clear(s).fleets[1]);
  });
  it('refuses Ready until all five ships are placed',()=>{
    let s=fresh();
    for(let id=0;id<5;id++){
      expect(ready(s)).toBe(s);
      s=place(s,id,at(id,0),'across')!;
    }
    const playing=ready(s);
    expect(playing.placing).toBeUndefined();
    expect(playing.turn).toBe(0);
    expect(playing.fleets).toEqual([{ships:s.placing,shots:Array(100).fill(false)},s.fleets[1]]);
  });
  it('leaves a whole game for a device on an older version, and carries on what it played',()=>{
    const s=fresh([3,2]);
    expect(unplaced(s.fleets[0].ships)).toEqual([]);
    // An older version ignores the layout, so its save still carries one.
    const {placing,...older}=s;
    const played={...computer(fire(older,0)),placing};
    expect(played.winner).toBeNull();
    expect(played.record).toEqual([3,2]);
    expect(layout(played)).toBeNull();
    expect(fire(played,1).shots).toBe(3);
  });
  it('is ready straight after Randomize',()=>expect(ready(randomize(fresh())).placing).toBeUndefined());
  it('takes no shots during placement and no placement after Ready',()=>{
    const s=lined(),playing=ready(s);
    expect(fire(s,0)).toBe(s);
    expect(computer({...s,turn:1})).toEqual({...s,turn:1});
    expect(place(playing,0,at(9,0),'across')).toBeNull();
    expect(rotate(playing,0)).toBeNull();
    for(const change of [lift(playing,0),clear(playing),randomize(playing)])expect(change).toBe(playing);
  });
});

describe('Battleship play',()=>{
  /** The computer's fleet lies in the same known rows as yours. */
  const known=():State=>{const s=ready(lined());return {...s,fleets:[s.fleets[0],{ships:[...s.fleets[0].ships],shots:Array(100).fill(false)}]};};
  const shoot=(s:State,target:number)=>({...fire(s,target),turn:0 as const});

  it('places random fleets of the right sizes without overlaps',()=>{
    for(let i=0;i<100;i++){
      const f=fleet();
      expect(f.ships.filter(x=>x>=0)).toHaveLength(17);
      sizes.forEach((size,id)=>{expect(cells(f.ships,id)).toHaveLength(size);expect(siteOf(f.ships,id)).not.toBeNull();});
    }
  });
  it('changes turns on a shot and remembers it as the last one',()=>{
    const s=fire(known(),at(0,1));
    expect(s.turn).toBe(1);
    expect(s.shots).toBe(1);
    expect(s.fleets[1].last).toBe(1);
    expect(s.fleets[0].last).toBeUndefined();
  });
  it('refuses a repeated shot, and shots off the board',()=>{
    const s=shoot(known(),0);
    for(const target of [0,-1,100])expect(fire(s,target)).toBe(s);
  });
  it('says miss, hit and which ship sank',()=>{
    let s=fire(known(),99);
    expect(s.message).toBe('You missed.');
    s=shoot(known(),at(4,0));
    expect(s.message).toBe('You hit a ship!');
    s=fire(s,at(4,1));
    expect(s.message).toBe('You sank the destroyer!');
    expect(computer({...known(),turn:1},()=>0).message).toBe('Computer hit your carrier.');
  });
  for(const [id,size] of [[0,5],[1,4],[2,3],[3,3],[4,2]])it(`sinks a ship of ${size} (ship ${id+1}) on its last square`,()=>{
    let s=known();
    for(let i=0;i<size;i++){
      expect(sunk(s.fleets[1],id)).toBe(false);
      s=shoot(s,at(id,i));
    }
    expect(sunk(s.fleets[1],id)).toBe(true);
    expect(remaining(s.fleets[1])).toBe(4);
    expect(s.winner).toBeNull();
  });
  it('wins on the seventeenth hit, counts it once and takes no more shots',()=>{
    let s=known();
    sizes.forEach((size,id)=>{for(let i=0;i<size;i++){expect(s.winner).toBeNull();s={...fire(s,at(id,i))};if(s.winner===null)s={...s,turn:0};}});
    expect(s.winner).toBe(0);
    expect(s.record).toEqual([1,0]);
    expect(fire(s,99)).toBe(s);
  });
  it('lets the computer win too',()=>{
    let s:State={...known(),turn:1};
    for(let i=0;i<100&&s.winner===null;i++)s={...computer(s,seeded(i)),turn:1};
    expect(s.winner).toBe(1);
    expect(s.record).toEqual([0,1]);
  });
  it('follows up a hit next to it, but not beside a sunk ship',()=>{
    expect(targets(shoot(known(),at(0,0)).fleets[1])).toEqual([10,1]);
    const s=shoot(shoot(known(),at(4,0)),at(4,1));
    expect(targets(s.fleets[1])).toHaveLength(49);
  });
  it('resumes a game saved by the previous build in the firing phase',()=>{
    const s=save as unknown as State;
    expect(s.placing).toBeUndefined();
    const open=s.fleets[1].shots.findIndex(shot=>!shot);
    const next=fire(s,open);
    expect(next.shots).toBe(s.shots+1);
    expect(next.fleets.map(f=>f.ships)).toEqual(s.fleets.map(f=>f.ships));
    expect(computer(next).turn).toBe(0);
  });
  it('still offers a ready game for a random start',()=>expect(remaining(start().fleets[0])).toBe(5));
});
