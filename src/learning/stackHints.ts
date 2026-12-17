import { cardsAt, capacity, ordered, red, suits, label as freeLabel, symbol as freeSymbol,
  type Place, type State as FreeCell } from '../games/freecell/engine';
import { movable, label as spiderLabel, symbol as spiderSymbol, type State as Spider } from '../games/spider/engine';

export function freeCellTip(s: FreeCell, selected: Place | null): string {
  if (s.foundations.every(p=>p.length===13)) return 'All cards are home. Start another deal.';
  const sources: Place[] = [
    ...s.free.flatMap((c,index)=>c?[{kind:'free' as const,index}]:[]),
    ...s.tableau.flatMap((pile,index)=>pile.flatMap((_,offset)=>ordered(pile.slice(offset))?[{kind:'tableau' as const,index,offset}]:[])),
  ];
  const sourceLabel=(src: Place)=>src.kind==='free'?'free cell '+(src.index+1):'tableau column '+(src.index+1);
  const find = (candidates: Place[]) => {
    for (const src of candidates) {
      const cards=cardsAt(s,src), c=cards[0];
      if(!ordered(cards))continue;
      const index=suits.indexOf(c.suit);
      if(cards.length===1&&c.rank===s.foundations[index].length+1)
        return 'Move '+freeLabel(c.rank)+freeSymbol(c.suit)+' from '+sourceLabel(src)+' to foundation '+(index+1)+'. Foundations build up in suit.';
    }
    for (const src of candidates) {
      const cards=cardsAt(s,src), c=cards[0];
      if(!ordered(cards))continue;
      const dst=s.tableau.findIndex((pile,index)=>{
        const top=pile.at(-1);
        return !(src.kind==='tableau'&&src.index===index)&&cards.length<=capacity(s,index)&&
          !!top&&top.rank===c.rank+1&&red(top)!==red(c);
      });
      if(dst>=0)return 'Move '+freeLabel(c.rank)+freeSymbol(c.suit)+' from '+sourceLabel(src)+' to tableau column '+(dst+1)+'. This builds a descending alternating-color sequence.';
    }
    return null;
  };
  const suggestion = selected && find([selected]) || find(sources);
  if(suggestion)return suggestion;
  return 'Use an empty free cell or tableau column to free a useful card. Keep temporary spaces available for larger transfers.';
}

export function spiderTip(s: Spider, selected: {col:number;offset:number} | null): string {
  if(s.completed===8)return 'All runs are completed. Start a new game.';
  const sources=s.tableau.flatMap((pile,col)=>pile.flatMap((_,offset)=>movable(pile,offset)?[{col,offset}]:[]));
  const find=(choices: typeof sources)=>{
    for(const src of choices){
      const c=s.tableau[src.col][src.offset];
      if(!c?.up||!movable(s.tableau[src.col],src.offset))continue;
      const dst=s.tableau.findIndex((pile,col)=>col!==src.col&&pile.at(-1)?.rank===c.rank+1&&pile.at(-1)?.suit===c.suit);
      if(dst>=0)return 'Move '+spiderLabel(c.rank)+spiderSymbol(c.suit)+' from column '+(src.col+1)+' onto column '+(dst+1)+'. Joining same-suit sequences helps complete king-to-ace runs.';
    }
    return null;
  };
  const suggestion=selected&&find([selected])||find(sources);
  return suggestion??(s.tableau.some(p=>!p.length)?'Use an empty column to reorganize descending runs. Fill all columns before dealing.':
    s.stock.length>=10?'Consider a legal cross-suit move before dealing ten more cards.':'Look for a legal descending move or undo a move to open another path.');
}
