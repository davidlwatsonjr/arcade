import {useConfirm} from '../../components/confirm';
import { LearningTip } from '../../learning/Learning';
import { GameAction, Thinking } from '../../components/GameFeedback';
import {computerDelay} from '../../accessibility/preferences';
import {spokenCard} from '../../accessibility/cardSpeech';
import { useCardDrag } from '../../hooks/useCardDrag';
import './style.css';
import {useEffect,useState} from 'react';
import {usePersistentState} from '../../hooks/usePersistentState';
import {hasGameInProgress} from '../../lobby/progress';
import {fresh,newRound,draw,meld,layoff,knock,discardCard,computerStep,total,label,meldValid,type State,type Card} from './engine';
function Face({card}:{card:Card}){return <span className={'tonk-card '+(card.suit==='♥'||card.suit==='♦'?'red':'')}>{label(card.rank)}<small>{card.suit}</small></span>}
export function Tonk({onBack}:{onBack:()=>void}){const ask=useConfirm();
 const [game,setGame]=usePersistentState<State>('arcade:tonk:v1',fresh);
 const [selected,setSelected]=useState<string[]>([]);
 useEffect(()=>{if(game.turn!==1||game.phase==='round-end')return;const t=setTimeout(()=>setGame(s=>computerStep(s)),computerDelay(490));return()=>clearTimeout(t)},[game,setGame]);
 const hand=game.hands[0].slice().sort((a,b)=>a.rank-b.rank||a.suit.localeCompare(b.suit));
 const isMyTurn=game.turn===0&&game.phase!=='round-end';
 const cards=hand.filter(c=>selected.includes(c.id));
 const validMeld=meldValid(cards);
 const canKnock=isMyTurn;
 function toggle(id:string){setSelected(s=>s.includes(id)?s.filter(x=>x!==id):[...s,id])}
 function action(f:(s:State)=>State){setGame(f);setSelected([])}
 type DragValue={kind:'stock'|'discard'}|{kind:'card';id:string};
 const drag=useCardDrag<DragValue>((value,target)=>{
   if(!isMyTurn)return;
   if(value.kind!=='card'){if(target==='hand'&&game.phase==='draw')action(s=>s.turn===0?draw(s,value.kind):s);return}
   if(game.phase!=='action')return;
   if(target==='discard'){action(s=>s.turn===0?discardCard(s,value.id):s);return}
   if(target==='meld'){const ids=selected.includes(value.id)?selected:[value.id];if(meldValid(hand.filter(c=>ids.includes(c.id))))action(s=>s.turn===0?meld(s,ids):s);else setSelected(old=>old.includes(value.id)?old:[...old,value.id]);return}
   if(target.startsWith('meld:')){const [,side,index]=target.split(':');action(s=>s.turn===0?layoff(s,value.id,Number(side) as 0|1,Number(index)):s)}
 });
 return <main className="arc-game arc-wide tonk-game"><LearningTip tip={()=>game.phase==='round-end'?'Review the remaining hand totals before starting a new round.':!isMyTurn?null:game.phase==='draw'?'Draw from stock or take the visible discard if it helps form a set or same-suit run.':validMeld?'Lay down your selected meld. This removes points from your hand.':'Look for a set of equal ranks or a same-suit run of at least three cards. Otherwise discard an unneeded high-value card.' }/>{game.turn===1&&game.phase!=='round-end' && <Thinking />}
 <div className="tonk-table">
 <div className="tonk-opponent"><b>Computer · {game.hands[1].length} cards</b><div className="tonk-backs">{game.hands[1].slice(0,5).map(c=><span key={c.id}>✦</span>)}</div></div>
 <div className="tonk-middle"><div {...drag.target('discard',isMyTurn&&game.phase==='action')}><h2>Discard</h2><span {...drag.source({kind:'discard'},isMyTurn&&game.phase==='draw'&&game.discard.length>0)} className="tonk-discard">{game.discard.length?<Face card={game.discard[game.discard.length-1]}/>: '—'}</span></div><div><h2>Draw pile</h2><span {...drag.source({kind:'stock'},isMyTurn&&game.phase==='draw')} className="tonk-stock">✦<small>{game.deck.length}</small></span></div></div>
 <div className="tonk-melds">{game.melds.map((groups,side)=><div key={side}><h3>{side===0?'Your melds':'Computer melds'}</h3><div className="tonk-groups">{groups.length?groups.map((group,i)=><span {...drag.target('meld:'+side+':'+i,isMyTurn&&game.phase==='action')} key={i}>{group.map(c=>label(c.rank)+c.suit).join(' ')}</span>):<small>None yet</small>}</div></div>)}</div>
 </div>
 <h2 className="arc-subtitle">Your hand · {total(hand)} points</h2>
 <div className="tonk-hand" {...drag.target('hand',isMyTurn&&game.phase==='draw')}>{hand.map(card=><button {...drag.source({kind:'card',id:card.id},isMyTurn&&game.phase==='action')} key={card.id} aria-label={spokenCard(card.rank,card.suit)} aria-pressed={selected.includes(card.id)} disabled={!isMyTurn||game.phase!=='action'} onClick={()=>toggle(card.id)} className={selected.includes(card.id)?'selected':''}><Face card={card}/></button>)}</div>
 <div className="tonk-turn-actions">{isMyTurn&&game.phase==='draw'&&<div className="tonk-actions"><button onClick={()=>action(s=>draw(s,'stock'))}>Draw stock</button><button disabled={!game.discard.length} onClick={()=>action(s=>draw(s,'discard'))}>Take discard</button></div>}{isMyTurn&&game.phase==='action'&&<div className="tonk-actions"><span className="tonk-meld-action" {...drag.target('meld')}><button disabled={!validMeld} onClick={()=>action(s=>meld(s,selected))}>Lay meld ({selected.length})</button></span><button disabled={selected.length!==1||!game.hands[0].some(c=>c.id===selected[0]&&c.id!==game.drawnDiscardId)} onClick={()=>action(s=>discardCard(s,selected[0]))}>Discard selected</button></div>}{isMyTurn&&game.phase==='action'&&cards.length===1&&game.melds.map((groups,side)=>groups.map((group,i)=>meldValid([...group,cards[0]])&&<button key={side+'-'+i} className="arc-secondary" onClick={()=>action(s=>layoff(s,selected[0],side as 0|1,i))}>Add card to {side===0?'your':'computer'} meld {i+1}</button>))}
 {canKnock&&<button className="tonk-knock" onClick={async()=>{if(await ask('Knock with '+total(hand)+' points? The opponent wins double if their total is equal or lower.','Knock'))action(s=>s.turn===0?knock(s):s)}}>Knock ({total(hand)} points)</button>}</div>
 <p className="card-drop-hint">Drag stock/discard to your hand to draw. Drag a card to discard or select cards and drag to meld.</p>
 <div className="arc-message" aria-live="polite">{game.message}</div>
 <GameAction key={game.round} inProgress={hasGameInProgress('tonk',game)} result={game.phase==='round-end' ? game.winner===0?'You win!':game.winner===1?'Computer wins':'Draw' : null} victory={game.winner===0} detail={game.message} className="play arc-action" onClick={()=>action(newRound)}>New round</GameAction>
 <div className="arc-score">Round {game.round} · Your points {game.scores[0]} · Computer points {game.scores[1]} · Stock {game.deck.length}</div>
 <GameAction className="arc-secondary" onClick={async()=>{if(await ask('Reset Tonk game and cumulative points?','Reset game')){setGame(fresh());setSelected([])}}}>Reset game and scores</GameAction></main>
}
