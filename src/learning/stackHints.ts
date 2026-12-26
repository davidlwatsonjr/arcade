import { cardsAt, capacity, ordered, red, suits, label as freeLabel, symbol as freeSymbol,
  type Place, type State as FreeCell } from '../games/freecell/engine';
import { legalMoves, canDeal, finished, label as spiderLabel, symbol as spiderSymbol, type State as Spider } from '../games/spider/engine';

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
  if(finished(s))return 'Start a new deal or replay the original layout.';
  const moves=legalMoves(s);
  const suggestion=(selected&&moves.find(m=>m.col===selected.col&&m.offset===selected.offset))||moves[0];
  if(suggestion){
    const c=s.tableau[suggestion.col][suggestion.offset];
    return 'Move '+spiderLabel(c.rank)+spiderSymbol(c.suit)+' from column '+(suggestion.col+1)+' to column '+(suggestion.to+1)+'. Prefer joining same-suit sequences and uncovering cards.';
  }
  if(canDeal(s))return 'Deal one new card to every column.';
  return s.undo.length ? 'No legal moves remain in this position. Undo a move to try another path, or resign.' : 'No legal moves remain. Resign or start a new deal.';
}
