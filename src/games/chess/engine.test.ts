import {Chess} from 'chess.js';
import {describe,expect,it} from 'vitest';
import {aiMove,evaluate,chessResult,restoreChess} from './engine';
describe('Chess outcomes',()=>{
 it('recognizes repeated positions even after reload',()=>{
  const game=new Chess();for(const move of ['Nf3','Nf6','Ng1','Ng8','Nf3','Nf6','Ng1','Ng8'])game.move(move);
  expect(chessResult(restoreChess(game.fen(),game.history()))).toBe('Draw by threefold repetition');
 });
 it.each([
  ['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1','Draw by stalemate'],
  ['7k/8/6K1/8/8/8/8/8 w - - 0 1','Draw by insufficient material'],
  ['7k/8/6K1/8/8/R7/8/8 w - - 100 51','Draw by fifty-move rule'],
  ['7k/6Q1/6K1/8/8/8/8/8 b - - 0 1','You win by checkmate']
 ])('handles terminal position %s',(fen,result)=>expect(chessResult(restoreChess(fen,[]))).toBe(result));
});
it('opens with 20 legal moves',()=>expect(new Chess().moves()).toHaveLength(20));
it('AI returns a legal black move',()=>{const g=new Chess();g.move('e4');const m=aiMove(g);expect(m).not.toBeNull();expect(g.moves({verbose:true}).some(x=>x.san===m?.san)).toBe(true)});
it('evaluates equal starting position',()=>expect(Math.abs(evaluate(new Chess()))).toBeLessThan(100));
