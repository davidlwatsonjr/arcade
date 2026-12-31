export const sizes = [12,24,36] as const;
export type Size = typeof sizes[number];
export const symbols = ['☀','☾','★','◆','♥','♣','♠','⚓','♞','♫','✿','☂','⚑','✈','⚙','♛','☕','❄'];
export const names = ['Sun','Moon','Star','Diamond','Heart','Club','Spade','Anchor','Knight','Music','Flower','Umbrella','Flag','Airplane','Gear','Crown','Cup','Snowflake'];
export type Best = { moves:number; seconds:number; wins:number };
export type State = {size:Size; cards:number[]; open:number[]; matched:number[]; moves:number; seconds:number; best:Partial<Record<Size,Best>>;
  /** The attempt that found the last pair. The pair is news until the next attempt. */
  found?:number};
export function fresh(size:Size=12,best:State['best']={},random=Math.random):State {
  const cards=Array.from({length:size},(_,i)=>i%(size/2));
  for(let i=cards.length-1;i>0;i--){const j=Math.floor(random()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]]}
  return {size,cards,open:[],matched:[],moves:0,seconds:0,best};
}
export const won=(s:State)=>s.matched.length===s.size;
export function reveal(s:State,i:number):State {
  if(won(s)||!Number.isInteger(i)||i<0||i>=s.size||s.open.length===2||s.open.includes(i)||s.matched.includes(i))return s;
  if(!s.open.length)return {...s,open:[i]};
  const first=s.open[0],moves=s.moves+1;
  if(s.cards[first]!==s.cards[i])return {...s,open:[first,i],moves};
  const matched=[...s.matched,first,i],next={...s,open:[],matched,moves,found:moves};
  if(matched.length!==s.size)return next;
  const old=s.best[s.size];
  return {...next,best:{...s.best,[s.size]:{moves:Math.min(old?.moves??moves,moves),seconds:Math.min(old?.seconds??s.seconds,s.seconds),wins:(old?.wins??0)+1}}};
}
export const conceal=(s:State):State=>s.open.length===2?{...s,open:[]}:s;
export const tick=(s:State):State=>!won(s)&&(s.open.length>0||s.moves>0)?{...s,seconds:s.seconds+1}:s;

export const clock=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
export const resultText=({moves,seconds}:Pick<State,'moves'|'seconds'>)=>`${moves} ${moves===1?'attempt':'attempts'} · ${clock(seconds)}`;
/** What the last tile showed and what to do next. */
export function describe(s:State):string {
  const [first,second]=s.open.map(i=>names[s.cards[i]]);
  if(won(s))return 'All pairs matched!';
  if(second)return `${first} and ${second} do not match.`;
  if(first)return `Tile ${s.open[0]+1} is ${first}. Find its match.`;
  return s.found===s.moves&&s.matched.length?`${names[s.cards[s.matched.at(-1)!]]} pair found. Choose another tile.`:'Choose a face-down tile.';
}
