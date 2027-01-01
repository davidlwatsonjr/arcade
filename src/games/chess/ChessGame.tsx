import {useEffect,useMemo,useRef,useState} from 'react';
import {flushSync} from 'react-dom';
import {Chess,type Color,type Move,type PieceSymbol,type Square} from 'chess.js';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {Modal} from '../../components/Modal';
import {computerDelay} from '../../accessibility/preferences';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';
import {advance,chessResult,computerMove,fresh,lastMove,replay,restoreChess,finish,sideOf,undo,undoSteps,type Game,type Level} from './engine';
import type {Question} from './computer.worker';
import './style.css';

// The trailing selector keeps phones from drawing a pawn as an emoji.
const glyphs={w:{k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'},b:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}} as const;
const glyph=(color:Color,type:PieceSymbol)=>glyphs[color][type]+'\uFE0E';
const names={k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'} as const;
const sides={w:'White',b:'Black'} as const;
const promotions=['q','r','b','n'] as const;

/** Squares count from the top left as you see the board, so Black sits at the bottom when you play Black. */
const squareAt=(at:number,side:Color)=>(side==='w'
  ?'abcdefgh'[at%8]+(8-Math.floor(at/8)):'hgfedcba'[at%8]+(1+Math.floor(at/8))) as Square;
const placeOf=(square:Square,side:Color)=>{
  const at=(8-Number(square[1]))*8+'abcdefgh'.indexOf(square[0]);
  return side==='w'?at:63-at;
};
const home=(side:Color)=>placeOf(side==='w'?'e2':'e7',side);

// Short enough to stay on one line beside the board on larger screens.
function describe(move:Move){
  if(move.san.startsWith('O-O'))return move.san.startsWith('O-O-O')?'castles queenside':'castles kingside';
  return names[move.piece]+(move.captured?` takes ${names[move.captured]} on `:' to ')+move.to+(move.promotion?`, becomes a ${names[move.promotion]}`:'');
}

export function ChessGame({onBack:_}:{onBack:()=>void}){
  const [state,setState]=usePersistentState<Game>('arcade:chess:v1',fresh);
  const [level]=useProfileState<Level>('arcade:chess:level','medium');
  const [picked,setPicked]=useState<Square|null>(null);
  const [note,setNote]=useState('');
  const [promoting,setPromoting]=useState<{state:Game;from:Square;to:Square}|null>(null);
  const side=sideOf(state);
  const focus=useBoardFocus(home(side));
  const moves=useRef<HTMLDivElement>(null);

  const {replayed,chess,last}=useMemo(()=>{
    const replayed=replay(state.fen,state.history),chess=replayed??new Chess(state.fen);
    return {replayed,chess,last:replayed&&lastMove(replayed)};
  },[state.fen,state.history]);
  const terminal=chessResult(chess,side),complete=!!terminal||state.complete;
  const yours=chess.turn()===side&&!complete,check=chess.isCheck();
  const selected=yours?picked:null;
  const legal=useMemo(()=>selected?chess.moves({square:selected,verbose:true}):[],[chess,selected]);
  const canUndo=undoSteps(state,replayed)>0;
  const started=state.history.length>(side==='b'?1:0);
  const choosing=!!replayed&&!started&&!complete;

  useEffect(()=>{
    if(terminal&&!state.complete){setState(old=>old===state?finish(old,chess):old);return;}
    if(chess.turn()===side||complete)return;
    // The computer searches during its pause, so the pause never adds to a long search.
    // Undo, a new game and leaving all end this effect, so a late answer is never played.
    let worker:Worker|undefined,answer:string|undefined,ready=false;
    const play=()=>{if(ready&&answer){const san=answer;setState(old=>old===state?advance(old,san):old);}};
    const answered=(san?:string)=>{answer=san;play();};
    const local=()=>answered(computerMove(restoreChess(state.fen,state.history),level==='hard'?'medium':level)?.san);
    const timer=setTimeout(()=>{ready=true;play();},computerDelay(440));
    try{
      worker=new Worker(new URL('./computer.worker.ts',import.meta.url),{type:'module'});
      worker.onmessage=event=>answered(event.data);
      worker.onerror=local;
      worker.postMessage({fen:state.fen,history:state.history,level} satisfies Question);
    }catch{local();}
    return()=>{clearTimeout(timer);worker?.terminate();};
  },[state,chess,side,complete,terminal,level,setState]);

  useEffect(()=>{if(moves.current)moves.current.scrollTop=moves.current.scrollHeight;},[state.history.length]);

  function play(from:Square,to:Square,promotion?:string){
    setState(old=>old===state?advance(old,{from,to,promotion}):old);
    setPicked(null);setNote('');
  }
  function make(move:Move){
    if(move.promotion)setPromoting({state,from:move.from,to:move.to});else play(move.from,move.to);
  }
  function pick(square:Square){
    const movable=chess.moves({square}).length>0;
    setPicked(movable?square:null);
    setNote(movable?'':check?'You are in check. That piece cannot stop it.':'That piece has no legal move.');
  }
  function choose(at:number){
    focus.setActive(at);
    if(!yours)return;
    const square=squareAt(at,side),move=legal.find(m=>m.to===square);
    if(move){make(move);return;}
    if(chess.get(square)?.color!==side||square===selected){setPicked(null);setNote('');return;}
    pick(square);
  }
  // Lifting a piece selects it, so a drag shows the same marks as a tap. Only its own square and its legal ones
  // are targets; the board behind them catches every other drop.
  const drag=useCardDrag<Square>((from,to)=>{
    if(from!==selected||to===from)return;
    const move=legal.find(m=>m.to===to);
    if(!move){setNote((check?'You are in check. ':'')+'That piece cannot move there.');return;}
    make(move);
    // The browser still sends the source a click, so the focus follows the piece after it.
    if(!move.promotion)setTimeout(()=>{
      const at=placeOf(move.to,side);
      if(focus.board.current?.contains(document.activeElement))focus.focus(at);else focus.setActive(at);
    });
  },square=>{if(yours)flushSync(()=>pick(square));});
  function closePromotion(at:Square){setPromoting(null);focus.setActive(placeOf(at,side));setTimeout(()=>focus.focus(placeOf(at,side)));}
  function begin(next:Color){
    setState(old=>({...fresh(next),record:old.record}));
    setPicked(null);setNote('');focus.restart(home(next));
  }
  function takeBack(){
    const previous=undo(state);
    setState(old=>old===state?previous:old);
    setPicked(null);setNote('');
    if(!undoSteps(previous,replay(previous.fen,previous.history)))focus.focus(home(side));
  }

  const result=terminal??(state.complete?'Draw':null);
  const status=result??(!yours?'Computer is thinking…'
    :note||(last?`Computer: ${describe(last)}. `:'')+(check?'You are in check.':'Your move.'));
  const hint=()=>{
    if(complete)return 'Review the result and start another game.';
    if(!yours)return null;
    const options=selected?legal:chess.moves({verbose:true});
    const move=options.find(m=>m.san.includes('#'))??options.find(m=>m.captured)??options.find(m=>/^[ed][45]$/.test(m.to))??options[0];
    if(!move)return 'Select another piece with a legal move.';
    return `Consider ${move.from} to ${move.to} (${move.san}). `+(check?'This is a legal response to check.':move.san.includes('#')?'This delivers checkmate.'
      :move.captured?'This captures a piece; consider whether the square is defended.':'Develop pieces and contest the center.');
  };

  return <main className="arc-game chess-game">
    <LearningTip tip={hint}/>
    {!yours&&!complete&&<span aria-hidden="true"><Thinking/></span>}
    <div ref={focus.board} className="chess-board" role="group" aria-label="Chess board. Use the arrow keys to move between squares." {...drag.target('board',yours)}>
      {Array.from({length:64},(_,at)=>{
        const square=squareAt(at,side),piece=chess.get(square),r=Math.floor(at/8),c=at%8;
        const chosen=selected===square,target=legal.some(m=>m.to===square);
        const moved=(last?.to??state.last)===square||last?.from===square,checked=check&&piece?.type==='k'&&piece.color===chess.turn();
        const name=[square+(piece?` ${sides[piece.color]} ${names[piece.type]}`:' empty'),checked&&(chess.isCheckmate()?'checkmated':'in check'),
          target&&(piece?'legal capture':'legal destination'),moved&&'last move'].filter(Boolean).join(', ');
        return <button type="button" key={at} aria-label={name} aria-pressed={yours&&piece?.color===side?chosen:undefined}
          className={['chess-cell',(r+c)%2===1&&'dark',chosen&&'chosen',target&&'target',moved&&'moved',checked&&'checked'].filter(Boolean).join(' ')}
          {...focus.square(at)} {...drag.source(square,yours&&piece?.color===side)} {...drag.target(square,chosen||target)} aria-disabled={!yours||undefined} onClick={()=>choose(at)}>
          {c===0&&<i className="rank" data-label={square[1]}/>}{r===7&&<i className="file" data-label={square[0]}/>}
          {piece&&<span className={piece.color==='w'?'white':'black'} data-shape={glyph('b',piece.type)}>{glyph(piece.color,piece.type)}</span>}
        </button>;
      })}
    </div>
    <div className="arc-message" aria-live={complete?'off':'polite'}>{status}</div>
    <GameAction inProgress={started} result={result} victory={!!terminal?.startsWith('You win')} className="play arc-action" onClick={()=>begin(side)}>New game</GameAction>
    <div className="chess-history">
      {choosing
        ?<fieldset className="chess-sides"><legend>Play as</legend>{(['w','b'] as const).map(color=>
          <label key={color}><input type="radio" name="chess-side" checked={side===color} onChange={()=>begin(color)}/><span>{glyph(color,'k')}</span>{sides[color]}</label>)}</fieldset>
        :<div ref={moves} className="chess-moves" role="region" aria-label="Move history" tabIndex={0}>
          <ol>{Array.from({length:Math.ceil(state.history.length/2)},(_,i)=><li key={i}><b>{i+1}.</b> {state.history.slice(i*2,i*2+2).join(' ')}</li>)}</ol>
        </div>}
      {!complete&&!choosing&&<button type="button" className="arc-secondary" disabled={!canUndo} onClick={takeBack}><span aria-hidden="true">↶</span> Undo</button>}
    </div>
    <div className="arc-score">Wins {state.record.wins} · Draws {state.record.draws} · Losses {state.record.losses}</div>
    {promoting?.state===state&&<Modal id="chess-promotion" title="Promote your pawn" closeLabel="Cancel promotion" footerLabel="Cancel" onClose={()=>closePromotion(promoting.from)}>
      <div className="chess-promotion">{promotions.map(type=><button type="button" key={type} onClick={()=>{play(promoting.from,promoting.to,type);closePromotion(promoting.to);}}>
        <span aria-hidden="true">{glyph(side,type)}</span>{names[type][0].toUpperCase()+names[type].slice(1)}</button>)}</div>
    </Modal>}
  </main>;
}
