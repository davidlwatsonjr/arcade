export type Suit = 'S' | 'H' | 'D' | 'C';
export type Card = {id:string, suit:Suit, rank:number, up:boolean};
export type Pile = {kind:'tableau'|'waste'|'foundation', index:number, offset?:number};
export type DrawCount = 1 | 3;
type RecordStats = {
  played:number, wins:number, bestMoves:number|null, bestSeconds:number|null, bestScore:number|null
};
export type Statistics = Record<DrawCount,RecordStats>;
type UndoStep = (
  {kind:'draw', count:number} | {kind:'recycle'} |
  {kind:'move', src:Pile, dst:Pile, count:number, flipped:boolean}
) & {afterMove:number, previousScore:number};
type PendingStep = {kind:'draw', count:number} | {kind:'recycle'} |
  {kind:'move', src:Pile, dst:Pile, count:number, flipped:boolean};
export type State = {
  stock:Card[], waste:Card[], tableau:Card[][], foundations:Record<Suit,Card[]>,
  // Older saves have suit-keyed piles without an explicit position.
  foundationSlots?: (Suit | null)[],
  drawCount?: DrawCount, seconds?:number,
  moves:number, wins:number, started?:boolean, legacyDeal?:boolean, score?:number, stats?:Statistics, history?:UndoStep[]
};

const suits:Suit[] = ['S','H','D','C'];
export const symbol = (s:Suit) => ({S:'♠',H:'♥',D:'♦',C:'♣'})[s];
export const label = (n:number) => ({1:'A',11:'J',12:'Q',13:'K'} as Record<number,string>)[n] || String(n);

export function fresh(random=Math.random, wins=0, drawCount:DrawCount=1):State {
  const deck = suits.flatMap(s => Array.from({length:13}, (_,i) =>
    ({id:`${s}${i+1}`, suit:s, rank:i+1, up:false})));
  for (let i=deck.length-1; i>0; i--) {
    const j = Math.floor(random()*(i+1));
    [deck[i],deck[j]] = [deck[j],deck[i]];
  }
  const tableau:Card[][] = [];
  for (let col=0; col<7; col++) {
    const pile = deck.splice(0,col+1);
    pile[pile.length-1].up = true;
    tableau.push(pile);
  }
  return {stock:deck,waste:[],tableau,foundations:{S:[],H:[],D:[],C:[]},
    foundationSlots:[null,null,null,null],drawCount,seconds:0,moves:0,wins,
    started:false,score:0,stats:emptyStats(),history:[]};
}

// Keep piles keyed by suit for compatibility with existing local/cloud
// saves. Positions are independent and belong to whichever ace starts them.
export function foundationSlots(state:State): (Suit | null)[] {
  const slots:(Suit | null)[] = [null,null,null,null];
  const saved = state.foundationSlots ?? suits;
  for (let i=0; i<slots.length; i++) {
    const suit = saved[i];
    if (suit && suits.includes(suit) && state.foundations[suit].length && !slots.includes(suit)) {
      slots[i] = suit;
    }
  }
  // Recover any occupied pile absent from the map (e.g. an older client
  // added to a saved game). Never change an existing occupied position.
  for (const suit of suits) {
    if (!state.foundations[suit].length || slots.includes(suit)) continue;
    const preferred = suits.indexOf(suit);
    slots[slots[preferred] === null ? preferred : slots.indexOf(null)] = suit;
  }
  return slots;
}

export const color = (c:Card) => c.suit==='H'||c.suit==='D' ? 'red' : 'black';
export function canStack(card:Card,destination:Card[]):boolean {
  if (!card.up) return false;
  if (!destination.length) return card.rank===13;
  const top = destination[destination.length-1];
  return top.up && top.rank===card.rank+1 && color(top)!==color(card);
}

const emptyRecord = ():RecordStats=>({played:0,wins:0,bestMoves:null,bestSeconds:null,bestScore:null});
const emptyStats = ():Statistics=>({1:emptyRecord(),3:emptyRecord()});
export const isStarted = (state:State)=>state.started===true || state.moves>0;
export const isComplete = (state:State)=>suits.every(suit=>state.foundations[suit].length===13);

// Old saves preserve their lifetime wins, but earlier draw modes and results
// are unknown. Count an unfinished legacy deal once, when stats first exist.
export function statistics(state:State):Statistics {
  const stats = state.stats ? {1:{...state.stats[1]},3:{...state.stats[3]}} : emptyStats();
  if ((!state.stats || state.started!==true) && isStarted(state) && !isComplete(state)) stats[state.drawCount??1].played++;
  return stats;
}

export function newDeal(state:State,random=Math.random,count:DrawCount=state.drawCount??1):State {
  return {...fresh(random,state.wins,count),stats:statistics(state)};
}

export function changeDrawCount(state:State,count:DrawCount,random=Math.random):State {
  if ((state.drawCount ?? 1)===count) return state;
  return isStarted(state) ? newDeal(state,random,count) : {...state,drawCount:count};
}

// Inverse operations keep the save much smaller than full board snapshots.
export const historyLimit = 180;
function availableHistory(state:State) {
  return state.history?.at(-1)?.afterMove===state.moves ? state.history : [];
}
function copyBoard(state:State):State {
  return {...state,...structuredClone({
    stock:state.stock,waste:state.waste,tableau:state.tableau,foundations:state.foundations
  })};
}
function recordAction(state:State,next:State,step:PendingStep,points:number):State {
  const stats=statistics(state), record=stats[state.drawCount??1];
  if (!isStarted(state)) record.played++;
  next.started=true;
  next.moves=state.moves+1;
  next.score=Math.max(0,(state.score??0)+points);
  next.stats=stats;
  next.legacyDeal=state.legacyDeal===true || ((!state.stats || state.started!==true) && isStarted(state));
  next.history=[...availableHistory(state).slice(1-historyLimit),
    {...step,afterMove:next.moves,previousScore:state.score??0}];
  if (isComplete(next)) {
    next.wins=state.wins+1;
    record.wins++;
    // An older saved deal has no complete score or timer history.
    if (!next.legacyDeal) {
      record.bestMoves=Math.min(record.bestMoves??Infinity,next.moves);
      record.bestSeconds=Math.min(record.bestSeconds??Infinity,next.seconds??0);
      record.bestScore=Math.max(record.bestScore??0,next.score);
    }
    next.history=[];
  }
  return next;
}

export function reveal(state:State):State {
  if (isComplete(state)) return state;
  const s = copyBoard(state);
  if (s.stock.length) {
    const count = Math.min(s.drawCount===3 ? 3 : 1,s.stock.length);
    for (let i=0; i<count; i++) {
      const c = s.stock.pop()!;
      c.up = true;
      s.waste.push(c);
    }
    return recordAction(state,s,{kind:'draw',count},0);
  }
  if (s.waste.length) {
    s.stock = s.waste.reverse().map(c=>({...c,up:false}));
    s.waste = [];
    return recordAction(state,s,{kind:'recycle'},-20);
  }
  return state;
}

function sourceCards(state:State,src:Pile,slots:(Suit|null)[]):Card[] {
  if (src.kind==='foundation') {
    const suit = slots[src.index];
    return suit ? state.foundations[suit].slice(-1) : [];
  }
  if (src.kind==='waste') return state.waste.slice(-1);
  const pile = state.tableau[src.index];
  if (!pile) return [];
  const offset = src.offset ?? pile.length-1;
  return offset>=0 && pile[offset]?.up ? pile.slice(offset) : [];
}

function acceptsFoundation(state:State,slots:(Suit|null)[],index:number,card:Card):boolean {
  if (!card.up || index<0 || index>=slots.length || !Number.isInteger(index)) return false;
  const suit = slots[index];
  if (suit===null) return card.rank===1 && !state.foundations[card.suit].length;
  return card.suit===suit && card.rank===state.foundations[suit].length+1;
}

export function foundationMoves(state:State,src:Pile):number[] {
  if (src.kind==='foundation') return [];
  const slots = foundationSlots(state);
  const cards = sourceCards(state,src,slots);
  if (cards.length!==1) return [];
  return slots.flatMap((_,i) => acceptsFoundation(state,slots,i,cards[0]) ? [i] : []);
}

export function move(state:State,src:Pile,dst:Pile):State {
  if (isComplete(state) || src.kind===dst.kind && src.index===dst.index) return state;
  const slots = foundationSlots(state);
  const cards = sourceCards(state,src,slots);
  if (!cards.length) return state;
  if (dst.kind==='foundation') {
    if (src.kind==='foundation' || cards.length!==1 || !acceptsFoundation(state,slots,dst.index,cards[0])) return state;
  } else if (dst.kind==='tableau') {
    const pile = state.tableau[dst.index];
    if (!pile || !canStack(cards[0],pile)) return state;
  } else return state;

  const s = copyBoard(state);
  let moved:Card[];
  let flipped=false;
  if (src.kind==='foundation') {
    const suit = slots[src.index]!;
    moved = s.foundations[suit].splice(-1,1);
    if (!s.foundations[suit].length) slots[src.index] = null;
  } else if (src.kind==='waste') {
    moved = s.waste.splice(-1,1);
  } else {
    const pile = s.tableau[src.index];
    moved = pile.splice(src.offset ?? pile.length-1);
    if (pile.length && !pile[pile.length-1].up) { pile[pile.length-1].up=true; flipped=true; }
  }
  if (dst.kind==='foundation') {
    const suit = moved[0].suit;
    slots[dst.index] = suit;
    s.foundations[suit].push(...moved);
  } else s.tableau[dst.index].push(...moved);
  s.foundationSlots = slots;
  const points=(dst.kind==='foundation'?10:src.kind==='foundation'?-15:src.kind==='waste'?5:0)+(flipped?5:0);
  return recordAction(state,s,{kind:'move',src,dst,count:moved.length,flipped},points);
}

export function canUndo(state:State) {
  return !isComplete(state) && availableHistory(state).length>0;
}

export function undo(state:State):State {
  if (!canUndo(state)) return state;
  const history=availableHistory(state);
  const step=history.at(-1)!;
  const s=copyBoard(state);
  const slots=foundationSlots(s);
  if (step.kind==='draw') {
    if (s.waste.length<step.count) return state;
    s.stock.push(...s.waste.splice(-step.count).reverse().map(c=>({...c,up:false})));
  } else if (step.kind==='recycle') {
    if (s.waste.length || !s.stock.length) return state;
    s.waste=s.stock.reverse().map(c=>({...c,up:true}));
    s.stock=[];
  } else {
    const suit=slots[step.dst.index];
    const destination=step.dst.kind==='foundation' && suit ? s.foundations[suit] :
      step.dst.kind==='tableau' ? s.tableau[step.dst.index] : undefined;
    if (!destination || destination.length<step.count) return state;
    const cards=destination.splice(-step.count);
    if (step.dst.kind==='foundation' && !destination.length) slots[step.dst.index]=null;
    if (step.src.kind==='foundation') {
      const suit=cards[0].suit;
      slots[step.src.index]=suit;
      s.foundations[suit].push(...cards);
    } else if (step.src.kind==='waste') s.waste.push(...cards);
    else {
      const pile=s.tableau[step.src.index];
      if (step.flipped && pile.length) pile[pile.length-1].up=false;
      pile.push(...cards);
    }
  }
  return {...s,foundationSlots:slots,moves:state.moves-1,score:step.previousScore,history:history.slice(0,-1)};
}

type Transfer = {kind:'move',src:Pile,dst:Pile};
export type Hint = Transfer | {kind:'draw'};
function foundationTransfer(state:State):Transfer|null {
  const sources:Pile[]=[{kind:'waste',index:0},...state.tableau.map((_,index)=>({kind:'tableau' as const,index}))];
  for (const src of sources) {
    const index=foundationMoves(state,src)[0];
    if (index!==undefined) return {kind:'move',src,dst:{kind:'foundation',index}};
  }
  return null;
}

export function hint(state:State):Hint|null {
  if (isComplete(state)) return null;
  const toFoundation=foundationTransfer(state);
  if (toFoundation) return toFoundation;
  const slots=foundationSlots(state);
  const sources:Pile[]=[{kind:'waste',index:0}];
  state.tableau.forEach((pile,index)=>pile.forEach((card,offset)=>{
    if (card.up) sources.push({kind:'tableau',index,offset});
  }));
  let best:Transfer|null=null, rating=-1;
  for (const src of sources) {
    const cards=sourceCards(state,src,slots);
    if (!cards.length) continue;
    for (let index=0;index<state.tableau.length;index++) {
      const pile=state.tableau[index];
      if (src.kind==='tableau' && (src.index===index || !pile.length && src.offset===0)) continue;
      if (!canStack(cards[0],pile)) continue;
      const rank=src.kind==='waste'?2:src.offset!>0&&!state.tableau[src.index][src.offset!-1].up?3:1;
      if (rank>rating) { rating=rank; best={kind:'move',src,dst:{kind:'tableau',index}}; }
    }
  }
  return best ?? (state.stock.length||state.waste.length ? {kind:'draw'} : null);
}

// Only offer a finish after the tableau is completely exposed. Use legal
// foundation moves and stock draws, and stop at the first repeated stock
// configuration without progress. Never reveal hidden tableau cards or guess.
export function autoComplete(state:State):State {
  if (isComplete(state) || state.tableau.some(pile=>pile.some(c=>!c.up))) return state;
  let current=state;
  const seen=new Set<string>();
  while (!isComplete(current)) {
    const transfer=foundationTransfer(current);
    if (transfer) {
      current=move(current,transfer.src,transfer.dst);
      seen.clear();
      continue;
    }
    const signature=current.stock.map(c=>c.id).join(',')+'|'+current.waste.map(c=>c.id).join(',');
    if (seen.has(signature)) return state;
    seen.add(signature);
    const next=reveal(current);
    if (next===current) return state;
    current=next;
  }
  return current;
}
