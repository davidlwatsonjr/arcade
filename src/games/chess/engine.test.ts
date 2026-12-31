import {Chess} from 'chess.js';
import {describe,expect,it} from 'vitest';
import {advance,chessResult,computerMove,finish,fresh,lastMove,replay,restoreChess,undo,undoSteps,type Game,type Level} from './engine';
import {Board} from './search';
import positions from './positions.json' with {type:'json'};

const at=(fen:string,extra:Partial<Game>={}):Game=>({...fresh(),fen,...extra});
const play=(moves:string,side:'w'|'b'='w')=>moves.split(' ').reduce<Game>((game,move)=>advance(game,move),fresh(side));
const piece=(game:Game,square:string)=>{const p=new Chess(game.fen).get(square as 'a1');return p?p.color+p.type:null;};

describe('Chess outcomes',()=>{
  const repeats='Nf3 Nf6 Ng1 Ng8 Nf3 Nf6 Ng1 Ng8';
  it('recognizes repeated positions even after reload',()=>{
    const game=new Chess();for(const move of repeats.split(' '))game.move(move);
    expect(chessResult(restoreChess(game.fen(),game.history()))).toBe('Draw by threefold repetition');
  });
  it('still counts repetition when a saved game is loaded partway',()=>{
    const saved=JSON.parse(JSON.stringify(play(repeats.slice(0,-4)))) as Game;
    expect(saved.complete).toBe(false);
    const ended=advance(saved,'Ng8');
    expect(ended).toMatchObject({complete:true,record:{wins:0,losses:0,draws:1}});
  });
  it.each([
    ['7k/5Q2/6K1/8/8/8/8/8 b - - 0 1','Draw by stalemate'],
    ['7k/8/6K1/8/8/8/8/8 w - - 0 1','Draw by insufficient material'],
    ['7k/8/6K1/8/8/R7/8/8 w - - 100 51','Draw by fifty-move rule'],
    ['7k/6Q1/6K1/8/8/8/8/8 b - - 0 1','You win by checkmate'],
  ])('handles terminal position %s',(fen,result)=>expect(chessResult(restoreChess(fen,[]))).toBe(result));
  it('names the winner from your side',()=>{
    const mated='7k/6Q1/6K1/8/8/8/8/8 b - - 0 1';
    expect(chessResult(new Chess(mated),'b')).toBe('Computer wins by checkmate');
    expect(finish(at(mated,{side:'b'}),new Chess(mated)).record).toEqual({wins:0,losses:1,draws:0});
    expect(finish(at(mated),new Chess(mated)).record).toEqual({wins:1,losses:0,draws:0});
  });
  it('counts a finished game once',()=>{
    const ended=play('f3 e5 g4 Qh4#','b');
    expect(ended).toMatchObject({complete:true,record:{wins:1,losses:0,draws:0}});
    expect(finish(ended,new Chess(ended.fen))).toBe(ended);
    expect(advance(ended,'a3')).toBe(ended);
  });
});

describe('Chess rules from both sides',()=>{
  it.each([
    ['White kingside','4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1','e1','g1','f1','wr'],
    ['White queenside','4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1','e1','c1','d1','wr'],
    ['Black kingside','r3k2r/8/8/8/8/8/8/4K3 b kq - 0 1','e8','g8','f8','br'],
    ['Black queenside','r3k2r/8/8/8/8/8/8/4K3 b kq - 0 1','e8','c8','d8','br'],
  ])('castles %s',(_,fen,from,to,square,rook)=>expect(piece(advance(at(fen),{from,to}),square)).toBe(rook));
  it.each([
    ['White through check','4kr2/8/8/8/8/8/8/R3K2R w KQ - 0 1','e1','g1'],
    ['White out of check','4k3/8/8/8/4r3/8/8/R3K2R w KQ - 0 1','e1','c1'],
    ['Black through check','r3k2r/8/8/8/8/8/8/3RK3 b kq - 0 1','e8','c8'],
    ['Black into check','r3k2r/8/8/8/8/8/8/4K1R1 b kq - 0 1','e8','g8'],
  ])('refuses castling: %s',(_,fen,from,to)=>{const game=at(fen);expect(advance(game,{from,to})).toBe(game);});
  it.each([
    ['White','4k3/3p4/8/4P3/8/8/8/4K3 b - - 0 1','d5','e5','d6','d5','wp'],
    ['Black','4k3/8/8/8/4p3/8/3P4/4K3 w - - 0 1','d4','e4','d3','d4','bp'],
  ])('%s captures en passant at once, and not a move later',(_,fen,double,from,to,victim,pawn)=>{
    const offered=advance(at(fen),double),taken=advance(offered,{from,to});
    expect(piece(taken,to)).toBe(pawn);
    expect(piece(taken,victim)).toBeNull();
    const king=(game:Game)=>advance(game,new Chess(game.fen).moves({verbose:true}).find(m=>m.piece==='k')!);
    const later=king(king(offered));
    expect(advance(later,{from,to})).toBe(later);
  });
  it.each(['q','r','b','n'].flatMap(type=>[
    [type,'White','by move','7k/P7/8/8/8/8/8/K7 w - - 0 1','a7','a8','w'],
    [type,'White','by capture','1r5k/P7/8/8/8/8/8/K7 w - - 0 1','a7','b8','w'],
    [type,'Black','by move','k7/8/8/8/8/8/p7/7K b - - 0 1','a2','a1','b'],
    [type,'Black','by capture','k7/8/8/8/8/8/p7/1R5K b - - 0 1','a2','b1','b'],
  ]))('promotes to %s for %s %s',(promotion,_side,_how,fen,from,to,color)=>
    expect(piece(advance(at(fen),{from,to,promotion}),to)).toBe(color+promotion));
  it('needs a choice to promote',()=>{const game=at('7k/P7/8/8/8/8/8/K7 w - - 0 1');expect(advance(game,{from:'a7',to:'a8'})).toBe(game);});
  it.each([
    ['White','4r2k/8/8/8/8/8/4B3/4K3 w - - 0 1','e2','d3'],
    ['Black','4k3/4b3/8/8/8/8/8/4R2K b - - 0 1','e7','d6'],
  ])('refuses a %s move that leaves the king in check',(_,fen,from,to)=>{const game=at(fen);expect(advance(game,{from,to})).toBe(game);});
});

it('hands each caller its own position',()=>{
  const game=play('e4 e5 Nf3'),first=replay(game.fen,game.history)!,second=replay(game.fen,game.history)!;
  first.undo();
  expect(second).not.toBe(first);
  expect(second.fen()).toBe(game.fen);
  expect(replay(game.fen,game.history)!.fen()).toBe(game.fen);
});

describe('Chess undo',()=>{
  const back=(game:Game)=>undo(game);
  it('returns to your previous turn after the computer replies',()=>
    expect(back(play('e4 e5 Nf3 Nc6'))).toMatchObject({history:['e4','e5'],last:'e5',fen:play('e4 e5').fen}));
  it('takes back only your move while the computer is thinking',()=>
    expect(back(play('e4 e5 Nf3'))).toMatchObject({history:['e4','e5'],fen:play('e4 e5').fen}));
  it('never takes back the computer’s opening move',()=>{
    const opened=play('e4','b');
    expect(undo(opened)).toBe(opened);
    expect(undo(play('e4 e5 Nf3','b')).history).toEqual(['e4']);
  });
  it('does nothing at the start, after the end, or without a full history',()=>{
    for(const game of [fresh(),play('f3 e5 g4 Qh4#'),at('4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1',{history:['Kf8']})]){
      expect(undoSteps(game,replay(game.fen,game.history))).toBe(0);
      expect(undo(game)).toBe(game);
    }
  });
  it('reports the last move without changing the game',()=>{
    const game=restoreChess(play('e4 e5 Nf3').fen,['e4','e5','Nf3']);
    expect(lastMove(game)).toMatchObject({from:'g1',to:'f3'});
    expect(game.history()).toEqual(['e4','e5','Nf3']);
    expect(lastMove(new Chess())).toBeNull();
  });
});

describe('Chess computer',()=>{
  // Published move counts: https://www.chessprogramming.org/Perft_Results
  const count=(board:Board,depth:number):number=>{
    const moves=board.moves();
    return depth===1?moves.length:moves.reduce((sum,move)=>{board.play(move);const n=count(board,depth-1);board.back();return sum+n;},0);
  };
  it.each([
    ['rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1',3,8902],
    ['r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1',3,97862],
    ['8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1',4,43238],
    ['r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1',3,9467],
    ['rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8',3,62379],
  ])('finds every legal move from %s',(fen,depth,total)=>expect(count(new Board(fen),depth)).toBe(total));
  it('agrees with chess.js on check and draws through whole games',()=>{
    let seed=7;const random=(n:number)=>{seed=(Math.imul(seed,1103515245)+12345)&0x7fffffff;return (seed>>8)%n;};
    let draws=0;
    for(let round=0;round<6;round++){
      const game=new Chess(),board=new Board(game.fen());
      while(!game.isGameOver()){
        const moves=game.moves({verbose:true}),quiet=moves.filter(m=>round%2&&m.piece!=='p'&&!m.captured);
        const move=quiet.length?quiet[random(quiet.length)]:moves[random(moves.length)];
        game.move(move);
        expect(board.play(board.find(move))).toBe(true);
        expect(board.check).toBe(game.isCheck());
        expect(board.drawn).toBe(game.isInsufficientMaterial()||game.isThreefoldRepetition()||game.isDrawByFiftyMoves());
      }
      if(board.drawn)draws++;
    }
    expect(draws).toBeGreaterThan(0);
  },20000);
  // Recorded from the search this one replaced.
  it('plays Medium exactly as Chess always has',()=>{
    for(const [fen,san] of positions.medium)expect([fen,computerMove(new Chess(fen))?.san]).toEqual([fen,san]);
  });
  it('plays the same Medium strategy for White',()=>{
    // The same positions with the colors swapped and the board turned over.
    const swap=(text:string)=>text.replace(/[a-z]/gi,ch=>ch===ch.toLowerCase()?ch.toUpperCase():ch.toLowerCase());
    for(const [fen] of positions.medium.slice(0,12)){
      const [rows,,castling,pass,quiet,number]=fen.split(' ');
      const turned=[swap(rows.split('/').reverse().join('/')),'w',swap(castling).split('').sort().join('')||'-',pass.replace(/[36]/,n=>n==='3'?'6':'3'),quiet,number].join(' ');
      const black=computerMove(new Chess(fen))!,white=computerMove(new Chess(turned))!;
      const score=(start:string,move:{san:string})=>{const g=new Chess(start);g.move(move.san);return g.board().flat().reduce((sum,p)=>sum+(p?({p:1,n:3,b:3,r:5,q:9,k:0}[p.type])*(p.color===new Chess(start).turn()?1:-1):0),0);};
      expect(white.color).toBe('w');
      expect(score(turned,white)).toBe(score(fen,black));
    }
  });
  it.each(['easy','medium','hard'] as const)('%s always answers with a legal move, and with nothing after the end',level=>{
    for(const fen of [positions.medium[3][0],'7k/8/8/8/8/8/p7/7K b - - 0 1','8/8/8/8/8/5k2/6q1/7K w - - 0 1']){
      const game=new Chess(fen),move=computerMove(game,level,{nodes:2000});
      if(game.isGameOver())expect(move).toBeNull();else expect(game.moves()).toContain(move!.san);
    }
  });
  it('Hard takes a draw by repetition rather than lose, and avoids one when winning',()=>{
    const near=(moves:string,start:string)=>{const g=new Chess(start);moves.split(' ').forEach(m=>g.move(m));return g;};
    // White is a queen down but can check forever on e8 and h5.
    const losing=near('Qe8+ Kh7 Qh5+ Kg8 Qe8+ Kh7','6k1/6p1/8/7Q/8/8/1q4PP/r5BK w - - 0 1');
    expect(computerMove(losing,'hard',{nodes:60000})!.san).toBe('Qh5+');
    const winning=near('Ke2 Kg8 Kd2 Kh8 Ke2 Kg8 Kd2 Kh8','7k/8/8/8/8/8/8/1Q2K3 w - - 0 1'); // Ke2 would repeat a third time
    const move=computerMove(winning,'hard',{nodes:60000})!;
    winning.move(move);
    expect(winning.isThreefoldRepetition()).toBe(false);
  });
  it('stops at its limits',()=>{
    const busy=positions.medium[5][0],start=performance.now();
    expect(computerMove(new Chess(busy),'hard',{ms:150})).not.toBeNull();
    expect(performance.now()-start).toBeLessThan(1500);
  });
  // Published "Win at Chess" positions where Stockfish 16 (depth 19) agrees the answer is best by at least a pawn.
  it('solves more tactics at each level',()=>{
    const solved=(level:Level)=>positions.tactics.filter(([fen,best])=>{const m=computerMove(new Chess(fen),level,{nodes:150000})!;return m.from+m.to+(m.promotion??'')===best;}).length;
    const [easy,medium,hard]=(['easy','medium','hard'] as const).map(solved);
    expect(positions.tactics.length).toBeGreaterThanOrEqual(20);
    expect(medium).toBeGreaterThan(easy);
    expect(hard).toBeGreaterThan(medium);
  },60000);
});
