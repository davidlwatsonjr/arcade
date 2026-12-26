import {describe,it,expect} from 'vitest';import {fresh,deal,move,movable,undo,type Card} from './engine';const c=(rank:number,suit:Card['suit']='S',id=rank):Card=>({rank,suit,id,up:true});describe('Spider',()=>{it('deals 104 cards with 50 stock',()=>{for(const mode of [1,2,4] as const){const s=fresh(mode);expect(s.stock.length).toBe(50);expect(s.tableau.flat().length).toBe(54);expect(new Set([...s.stock,...s.tableau.flat()].map(c=>c.id)).size).toBe(104)}});it('requires suited runs',()=>{expect(movable([c(5),c(4)],0)).toBe(true);expect(movable([c(5),c(4,'H')],0)).toBe(false)});it('deals ten and undoes',()=>{const s=fresh();const n=deal(s);expect(n.stock.length).toBe(40);expect(undo(n).tableau).toEqual(s.tableau)});it('disallows dealing to empty columns',()=>{const s=fresh();s.tableau[0]=[];expect(deal(s)).toBe(s)});it('collects complete suited run',()=>{const s=fresh();s.tableau[0]=[c(1)];s.tableau[1]=Array.from({length:12},(_,i)=>c(13-i));const n=move(s,0,0,1);expect(n.completed).toBe(1);expect(n.tableau[1]).toHaveLength(0)})});
import { canDeal, canMove, legalMoves, openingPosition, replay, resign, finished, type State } from './engine';

function position(tableau: Card[][], stock: Card[] = []): State {
  return { ...fresh(), tableau, stock, moves: 12, wins: 3 };
}

describe('Spider play guidance and deal lifecycle', () => {
  it('enumerates exactly the legal transfers including cross-suit destinations and empty columns', () => {
    const s = position([[c(9), c(8)], [c(10, 'H')], [], [c(9, 'D'), c(8, 'S')]]);
    const moves = legalMoves(s);
    expect(moves).toContainEqual({ col: 0, offset: 0, to: 1 });
    expect(moves).toContainEqual({ col: 0, offset: 0, to: 2 });
    expect(moves).not.toContainEqual({ col: 3, offset: 0, to: 1 });
    for (const [from, pile] of s.tableau.entries()) for (let offset = 0; offset < pile.length; offset++) {
      for (let to = 0; to < s.tableau.length; to++) {
        const listed = moves.some(m => m.col === from && m.offset === offset && m.to === to);
        expect(canMove(s, from, offset, to)).toBe(listed);
        expect(move(s, from, offset, to) !== s).toBe(listed);
      }
    }
  });
  it('distinguishes blocked stock from a truly stuck board and a legal deal', () => {
    const tableau = Array.from({ length: 10 }, (_, id) => [c(7, 'S', id)]);
    const stock = Array.from({ length: 10 }, (_, id) => c(8, 'S', id + 10));
    const s = position(tableau, stock);
    expect(legalMoves(s)).toEqual([]);
    expect(canDeal(s)).toBe(true);
    expect(legalMoves({ ...s, stock: [] })).toEqual([]);
    expect(canDeal({ ...s, stock: [] })).toBe(false);
    const empty = { ...s, tableau: [[], ...tableau.slice(1)] };
    expect(canDeal(empty)).toBe(false);
    expect(legalMoves(empty)).toHaveLength(9);
  });
  it('suggests same-suit or revealing moves without changing state or depending on hidden ranks', () => {
    const s = position([[{ ...c(4), up: false }, c(7)], [c(8)], [c(8, 'H')], []]);
    const before = JSON.stringify(s);
    expect(legalMoves(s)[0]).toEqual({ col: 0, offset: 1, to: 1 });
    expect(legalMoves({ ...s, tableau: [[{ ...c(11, 'D'), up: false }, c(7)], ...s.tableau.slice(1)] })).toEqual(legalMoves(s));
    expect(JSON.stringify(s)).toBe(before);
  });
  it('preserves the opening after the undo limit and can replay it without losing wins', () => {
    const start = fresh(4, 5, () => .5);
    let s = start;
    for (let i = 0; i < 154; i++) {
      const legal = legalMoves(s)[0];
      s = legal ? move(s, legal.col, legal.offset, legal.to) : deal(s);
    }
    expect(s.undo).toHaveLength(150);
    expect(s.undo[0].moves).toBe(4);
    const restarted = replay(s);
    expect(restarted).toMatchObject({ tableau: start.tableau, stock: start.stock, moves: 0, undo: [], wins: 5, mode: 4 });
    const { opening: _opening, ...oldSave } = s;
    expect(openingPosition(oldSave)).toBeUndefined();
    expect(replay(oldSave)).toBe(oldSave);
    const oldShort = { ...deal(start), opening: undefined };
    expect(replay(oldShort).tableau).toEqual(start.tableau);
  });
  it('resigns without mutating a board or wins; only replay/new deal can resume', () => {
    const s = deal(fresh(2, 7));
    const end = resign(s);
    expect(end).toMatchObject({ resigned: true, tableau: s.tableau, stock: s.stock, wins: 7 });
    expect(finished(end)).toBe(true);
    expect(resign(end)).toBe(end);
    expect(undo(end)).toBe(end);
    expect(deal(end)).toBe(end);
    expect(legalMoves(end)).toEqual([]);
    expect(move(end, 0, 5, 1)).toBe(end);
    expect(finished(replay(end))).toBe(false);
  });
});
