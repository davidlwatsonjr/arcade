export type Suit = 'S' | 'H' | 'D' | 'C';
export type Card = {id:string, suit:Suit, rank:number, up:boolean};
export type Pile = {kind:'tableau'|'waste'|'foundation', index:number, offset?:number};
export type DrawCount = 1 | 3;
export type State = {
  stock:Card[], waste:Card[], tableau:Card[][], foundations:Record<Suit,Card[]>,
  // Older saves have suit-keyed piles without an explicit position.
  foundationSlots?: (Suit | null)[],
  drawCount?: DrawCount, seconds?:number,
  moves:number, wins:number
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
    foundationSlots:[null,null,null,null],drawCount,seconds:0,moves:0,wins};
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

export function changeDrawCount(state:State,count:DrawCount,random=Math.random):State {
  if ((state.drawCount ?? 1)===count) return state;
  // A new mode can be applied to an untouched deal. A started game must
  // use a fresh deck so draw modes cannot be mixed in the same round.
  return state.moves>0 ? fresh(random,state.wins,count) : {...state,drawCount:count};
}

export function reveal(state:State):State {
  const s = structuredClone(state);
  if (s.stock.length) {
    const count = Math.min(s.drawCount===3 ? 3 : 1,s.stock.length);
    for (let i=0; i<count; i++) {
      const c = s.stock.pop()!;
      c.up = true;
      s.waste.push(c);
    }
  } else if (s.waste.length) {
    s.stock = s.waste.reverse().map(c=>({...c,up:false}));
    s.waste = [];
  } else return state;
  s.moves++;
  return s;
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
  if (src.kind===dst.kind && src.index===dst.index) return state;
  const slots = foundationSlots(state);
  const cards = sourceCards(state,src,slots);
  if (!cards.length) return state;
  if (dst.kind==='foundation') {
    if (src.kind==='foundation' || cards.length!==1 || !acceptsFoundation(state,slots,dst.index,cards[0])) return state;
  } else if (dst.kind==='tableau') {
    const pile = state.tableau[dst.index];
    if (!pile || !canStack(cards[0],pile)) return state;
  } else return state;

  const s = structuredClone(state);
  let moved:Card[];
  if (src.kind==='foundation') {
    const suit = slots[src.index]!;
    moved = s.foundations[suit].splice(-1,1);
    if (!s.foundations[suit].length) slots[src.index] = null;
  } else if (src.kind==='waste') {
    moved = s.waste.splice(-1,1);
  } else {
    const pile = s.tableau[src.index];
    moved = pile.splice(src.offset ?? pile.length-1);
    if (pile.length) pile[pile.length-1].up = true;
  }
  if (dst.kind==='foundation') {
    const suit = moved[0].suit;
    slots[dst.index] = suit;
    s.foundations[suit].push(...moved);
  } else s.tableau[dst.index].push(...moved);
  s.foundationSlots = slots;
  s.moves++;
  if (suits.every(suit=>s.foundations[suit].length===13)) s.wins++;
  return s;
}
