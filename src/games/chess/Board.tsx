import {useMemo,useRef,useEffect,useState} from 'react';
import {flushSync} from 'react-dom';
import type {Chess,Color,Move,PieceSymbol,Square} from 'chess.js';
import {Modal} from '../../components/Modal';
import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {useCardDrag} from '../../hooks/useCardDrag';

// The trailing selector keeps phones from drawing a pawn as an emoji.
const glyphs={w:{k:'♔',q:'♕',r:'♖',b:'♗',n:'♘',p:'♙'},b:{k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'}} as const;
export const glyph=(color:Color,type:PieceSymbol)=>glyphs[color][type]+'\uFE0E';
const names={k:'king',q:'queen',r:'rook',b:'bishop',n:'knight',p:'pawn'} as const;
export const sides={w:'White',b:'Black'} as const;
const promotions=['q','r','b','n'] as const;

/** Squares count from the top left as you see the board, so Black sits at the bottom when you play Black. */
const squareAt=(at:number,side:Color)=>(side==='w'
  ?'abcdefgh'[at%8]+(8-Math.floor(at/8)):'hgfedcba'[at%8]+(1+Math.floor(at/8))) as Square;
const placeOf=(square:Square,side:Color)=>{
  const at=(8-Number(square[1]))*8+'abcdefgh'.indexOf(square[0]);
  return side==='w'?at:63-at;
};
export const home=(side:Color)=>placeOf(side==='w'?'e2':'e7',side);

// Short enough to stay on one line on larger screens.
export function describe(move:Move){
  if(move.san.startsWith('O-O'))return move.san.startsWith('O-O-O')?'castles queenside':'castles kingside';
  return names[move.piece]+(move.captured?` takes ${names[move.captured]} on `:' to ')+move.to+(move.promotion?`, becomes a ${names[move.promotion]}`:'');
}

type Focus=ReturnType<typeof useBoardFocus>;
type Play=(from:Square,to:Square,promotion?:PieceSymbol)=>void;
/** Choosing and dragging a piece, and the piece a pawn becomes. All of it belongs to one position and is ignored in any other. */
export function useChoice(chess:Chess,side:Color,yours:boolean,focus:Focus,onPlay:Play){
  const [picked,setPicked]=useState<{position:string;square:Square}|null>(null);
  const [refused,setRefused]=useState<{position:string|null;text:string;times:number}>({position:null,text:'',times:0});
  const [promoting,setPromoting]=useState<{position:string;from:Square;to:Square}|null>(null);
  const position=chess.fen(); // Its move number tells a repeated position from an earlier one.
  const selected=yours&&picked?.position===position?picked.square:null;
  const legal=useMemo(()=>selected?chess.moves({square:selected,verbose:true}):[],[chess,selected]);
  const check=chess.isCheck();
  // Sending a move or losing the connection ends a refusal, so it does not come back later.
  useEffect(()=>{if(!yours)setRefused(old=>({...old,position:null}));},[yours]);

  const pending=yours&&promoting?.position===position?promoting:null;
  // Closing the choice removes the button that had the focus. It also closes with the connection or the match.
  const afterwards=useRef(0);
  useEffect(()=>{
    if(!pending)return;
    afterwards.current=placeOf(pending.from,side);
    return()=>{setTimeout(()=>{if(!document.activeElement||document.activeElement===document.body)focus.focus(afterwards.current);});};
  },[!pending]);

  const clear=()=>{setPicked(null);setRefused(old=>({...old,position:null}));};
  const refuse=(text:string)=>setRefused(old=>({position,text:(check?'You are in check. ':'')+text,times:old.times+1}));
  const play:Play=(from,to,promotion)=>{clear();onPlay(from,to,promotion);};
  function make(move:Move){
    if(move.promotion)setPromoting({position,from:move.from,to:move.to});else play(move.from,move.to);
  }
  function pick(square:Square){
    clear();
    if(chess.moves({square}).length)setPicked({position,square});
    else refuse(check?'That piece cannot stop it.':'That piece has no legal move.');
  }
  function choose(place:number){
    focus.setActive(place);
    if(!yours)return;
    const square=squareAt(place,side),move=legal.find(m=>m.to===square);
    if(move)make(move);
    else if(chess.get(square)?.color!==side||square===selected)clear();
    else pick(square);
  }
  // Lifting a piece selects it, so a drag shows the same marks as a tap. Only its own square and its legal ones
  // are targets; the board behind them catches every other drop.
  const drag=useCardDrag<Square>((from,to)=>{
    if(from!==selected||to===from)return;
    const move=legal.find(m=>m.to===to);
    if(!move){refuse('That piece cannot move there.');return;}
    make(move);
    // The browser still sends the source a click, so the focus follows the piece after it.
    if(!move.promotion)setTimeout(()=>{
      const place=placeOf(move.to,side);
      if(focus.board.current?.contains(document.activeElement))focus.focus(place);else focus.setActive(place);
    });
  },square=>{if(yours)flushSync(()=>pick(square));});
  return {
    selected,legal,choose,drag,clear,
    /** Why the last choice was refused. `times` changes with every refusal. */
    refused:yours&&refused.position===position?refused:undefined,
    promoting:pending,
    promote(type?:PieceSymbol){
      const {from,to}=promoting!;
      if(type)afterwards.current=placeOf(to,side);
      setPromoting(null);
      if(type)play(from,to,type);
    },
  };
}

export function Board({chess,side,yours,marked,choice,focus}:{
  /** The squares of the last move. */
  chess:Chess;side:Color;yours:boolean;marked:readonly (string|undefined)[];choice:ReturnType<typeof useChoice>;focus:Focus;
}){
  const {selected,legal,drag,promoting}=choice,check=chess.isCheck();
  return <>
    <div ref={focus.board} className="chess-board" role="group" aria-label="Chess board. Use the arrow keys to move between squares." {...drag.target('board',yours)}>
      {Array.from({length:64},(_,at)=>{
        const square=squareAt(at,side),piece=chess.get(square),r=Math.floor(at/8),c=at%8;
        const chosen=selected===square,target=legal.some(m=>m.to===square);
        const moved=marked.includes(square),checked=check&&piece?.type==='k'&&piece.color===chess.turn();
        const name=[square+(piece?` ${sides[piece.color]} ${names[piece.type]}`:' empty'),checked&&(chess.isCheckmate()?'checkmated':'in check'),
          target&&(piece?'legal capture':'legal destination'),moved&&'last move'].filter(Boolean).join(', ');
        return <button type="button" key={at} aria-label={name} aria-pressed={yours&&piece?.color===side?chosen:undefined}
          className={['chess-cell',(r+c)%2===1&&'dark',chosen&&'chosen',target&&'target',moved&&'moved',checked&&'checked'].filter(Boolean).join(' ')}
          {...focus.square(at)} {...drag.source(square,yours&&piece?.color===side)} {...drag.target(square,chosen||target)} aria-disabled={!yours||undefined} onClick={()=>choice.choose(at)}>
          {c===0&&<i className="rank" data-label={square[1]}/>}{r===7&&<i className="file" data-label={square[0]}/>}
          {piece&&<span className={piece.color==='w'?'white':'black'} data-shape={glyph('b',piece.type)}>{glyph(piece.color,piece.type)}</span>}
        </button>;
      })}
    </div>
    {promoting&&<Modal id="chess-promotion" title="Promote your pawn" closeLabel="Cancel promotion" footerLabel="Cancel" onClose={()=>choice.promote()}>
      <div className="chess-promotion">{promotions.map(type=><button type="button" key={type} onClick={()=>choice.promote(type)}>
        <span aria-hidden="true">{glyph(side,type)}</span>{names[type][0].toUpperCase()+names[type].slice(1)}</button>)}</div>
    </Modal>}
  </>;
}

export function MoveList({moves}:{moves:readonly string[]}){
  const list=useRef<HTMLDivElement>(null);
  useEffect(()=>{if(list.current)list.current.scrollTop=list.current.scrollHeight;},[moves.length]);
  return <div ref={list} className="chess-moves" role="region" aria-label="Move history" tabIndex={0}>
    <ol>{Array.from({length:Math.ceil(moves.length/2)},(_,i)=><li key={i}><b>{i+1}.</b> {moves.slice(i*2,i*2+2).join(' ')}</li>)}</ol>
  </div>;
}
