import {useEffect,useRef,useState,type KeyboardEvent} from 'react';
import {LearningTip} from '../../learning/Learning';
import {GameAction,Thinking} from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {usePersistentState} from '../../hooks/usePersistentState';
import {useProfileState} from '../../hooks/useProfileState';
import {advance,computerMove,fresh,movesFor,type Level,type Game,type Square} from './engine';
import './style.css';

const same=(a:Square|null|undefined,b:Square)=>!!a&&a[0]===b[0]&&a[1]===b[1];
const place=([r,c]:Square)=>`row ${r+1}, column ${c+1}`;
const steps:Record<string,Square>={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};

function outcome({finished,drawn,board}:Game){
  if(!finished)return null;
  if(finished==='draw')return {title:'Draw',detail:drawn==='moves'
    ?'40 moves each with no capture or uncrowned move.':'The same position came up three times.'};
  const loser=finished===1?'The computer has':'You have';
  const empty=!board.flat().some(p=>Math.sign(p)===-finished);
  return {title:finished===1?'You win!':'Computer wins',detail:`${loser} no ${empty?'pieces left':'legal move'}.`};
}

export function Checkers({onBack:_}:{onBack:()=>void}){
  const [game,setGame]=usePersistentState<Game>('arcade:checkers:v1',fresh);
  const [level]=useProfileState<Level>('arcade:checkers:level','medium');
  const [picked,setPicked]=useState<Square|null>(null);
  const [note,setNote]=useState('');
  const [active,setActive]=useState<Square>([5,0]);
  const [restarts,setRestarts]=useState(0);
  const grid=useRef<HTMLDivElement>(null);
  const {board,turn,forced,finished,last,record}=game;
  const yours=turn===1&&!finished;
  const legal=movesFor(board,turn,forced??undefined);
  const mustCapture=yours&&!!legal[0]?.capture;
  // A jump chain belongs to one piece, so it stays selected without another tap.
  const selected=yours?forced??picked:null;
  const result=outcome(game);

  useEffect(()=>{
    if(turn!==-1||finished)return;
    const timer=setTimeout(()=>setGame(old=>{
      if(old.turn!==-1||old.finished)return old;
      const move=computerMove(old.board,level,old.forced??undefined);
      return move?advance(old,move):old;
    }),computerDelay(390));
    return()=>clearTimeout(timer);
  },[board,turn,forced,finished,level,setGame]);

  // The replay button disappears when it is used; carry its focus to the board.
  useEffect(()=>{
    if(restarts&&(!document.activeElement||document.activeElement===document.body))
      grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({preventScroll:true});
  },[restarts]);

  function choose(square:Square){
    setActive(square);
    if(!yours)return;
    const move=legal.find(m=>same(selected,m.from)&&same(m.to,square));
    if(move){setGame(old=>old===game?advance(old,move):old);setPicked(null);setNote('');return;}
    if(legal.some(m=>same(m.from,square))){setPicked(square);setNote('');return;}
    const own=board[square[0]][square[1]]>0;
    if(forced){setNote('Keep jumping with the selected piece.');return;}
    if(own){setNote(mustCapture?'You must capture. Choose a piece marked with an arrow.':'That piece has no open square to move to.');return;}
    setPicked(null);setNote('');
  }
  function navigate(event:KeyboardEvent){
    const step=steps[event.key];
    if(!step||event.altKey||event.ctrlKey||event.metaKey)return;
    event.preventDefault();
    const r=active[0]+step[0],c=active[1]+step[1];
    if(r<0||r>7||c<0||c>7)return;
    grid.current?.querySelectorAll<HTMLElement>('.check-cell')[r*8+c]?.focus();
  }
  function reset(){
    setGame(old=>({...fresh(),record:old.record}));
    setPicked(null);setNote('');setActive([5,0]);setRestarts(n=>n+1);
  }

  const reply=last?.side===-1&&!forced?last.captured.length
    ?`Computer captured ${last.captured.length===1?'a piece':last.captured.length+' pieces'}. `
    :`Computer moved to ${place(last.path[last.path.length-1])}. `:'';
  const status=result?`${result.title.replace(/!$/,'')}. ${result.detail}`
    :!yours?'Computer is thinking…'
    :note||(forced?'Keep jumping with the same piece.':reply+(mustCapture?'You must capture.':'Your move.'));
  const hint=()=>{
    if(finished)return 'Start another game to practice captures and promotion.';
    if(!yours)return null;
    const move=legal.find(m=>same(selected,m.from))??legal[0];
    return move?`Move from ${place(move.from)} to ${place(move.to)}. `+(move.capture
      ?'Captures are mandatory; continue jumping if required.':'Advance toward the opposite side to promote a checker.'):'No legal moves remain.';
  };

  return <main className="arc-game checkers-game">
    <LearningTip tip={hint}/>
    {turn===-1&&!finished&&<span aria-hidden="true"><Thinking/></span>}
    <div ref={grid} className="checkers-grid" role="group" aria-label="Checkers board. Use the arrow keys to move between squares." onKeyDown={navigate}>
      {board.map((row,r)=>row.map((piece,c)=>{
        const square:Square=[r,c],dark=(r+c)%2===1,own=piece>0,king=Math.abs(piece)===2;
        const chosen=same(selected,square);
        const target=!!selected&&legal.some(m=>same(m.from,selected)&&same(m.to,square));
        const must=mustCapture&&!chosen&&legal.some(m=>same(m.from,square));
        const moved=!!last?.path.some(p=>same(p,square)),taken=!piece&&!!last?.captured.some(p=>same(p,square));
        const name=[`Row ${r+1} column ${c+1}`,piece?(own?'your':'computer')+(king?' king':' checker'):dark?'empty':'light square',
          target&&'legal destination',must&&'must capture',taken?'piece captured here':moved&&'last move'].filter(Boolean).join(', ');
        return <button type="button" key={r+'-'+c} aria-label={name} aria-pressed={own&&yours?chosen:undefined}
          className={['check-cell',dark&&'dark',chosen&&'chosen',target&&'target',must&&'must',moved&&'moved',taken&&'taken'].filter(Boolean).join(' ')}
          tabIndex={same(active,square)?0:-1} aria-disabled={!dark||!yours||undefined}
          onFocus={()=>setActive(square)} onClick={()=>dark?choose(square):setActive(square)}>
          {piece!==0&&<span className={'checker '+(own?'purple':'red')+(king?' king':'')}>{king&&<b>♛</b>}{own?'●':'×'}</span>}
        </button>;
      }))}
    </div>
    <div className="arc-message" aria-live={finished?'off':'polite'}>{status}</div>
    <GameAction inProgress={true} result={result?.title} detail={result?.detail} victory={finished===1} className="play arc-action" onClick={reset}>New game</GameAction>
    <div className="arc-score">Wins {record.wins} · Losses {record.losses} · Draws {record.draws??0}</div>
  </main>;
}
