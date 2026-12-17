import {useLastPlacement} from '../../hooks/useLastPlacement';
import { GameAction, Thinking } from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {useEffect} from 'react';
import {usePersistentState} from '../../hooks/usePersistentState';
import {start,play,computer,legal,type State} from './engine';
export function Reversi({onBack}:{onBack:()=>void}){const [s,set]=usePersistentState<State>('arcade:reversi:v1',start);const moves=s.turn===1&&s.winner===null?legal(s.board,1):[];
useEffect(()=>{if(s.turn!==-1||s.winner!==null)return;const t=setTimeout(()=>set(old=>computer(old)),computerDelay(420));return()=>clearTimeout(t)},[s,set]);const lastPlacement = useLastPlacement(s.board);
const score=[s.board.filter(x=>x===1).length,s.board.filter(x=>x===-1).length];
return <main className="arc-game">{s.turn===-1&&s.winner===null && <Thinking />}<div className="arc-score">You {score[0]} · Computer {score[1]} · Wins {s.record[0]}–{s.record[1]}</div><div className="ex-reversi" role="group" aria-label="Reversi board">{s.board.map((piece,i)=><button data-last={lastPlacement===i || undefined} key={i} disabled={!moves.includes(i)} onClick={()=>set(prev=>play(prev,i))} aria-label={'Row '+(Math.floor(i/8)+1)+', column '+(i%8+1)+', '+(piece===1?'your disc':piece===-1?'computer disc':moves.includes(i)?'legal move':'empty')}>{piece!==0?<span className={piece===1?'human':'bot'}/>:moves.includes(i)?<i/>:null}</button>)}</div><div className="arc-message" aria-live="polite">{s.message}</div><GameAction inProgress={s.board.filter(Boolean).length > 4} result={s.winner!==null ? s.winner===1?'You win!':s.winner===-1?'Computer wins':'Draw' : null} victory={s.winner===1} className="play arc-action" onClick={()=>set(prev=>start(prev.record))}>New game</GameAction></main>}
