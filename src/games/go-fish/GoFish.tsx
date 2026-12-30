import {useConfirm} from '../../components/confirm';
import { LearningTip } from '../../learning/Learning';
import { GameAction, Thinking } from '../../components/GameFeedback';
import { computerDelay } from '../../accessibility/preferences';
import { useCardDrag } from '../../hooks/useCardDrag';
import { useEffect } from 'react';
import { usePersistentState } from '../../hooks/usePersistentState';
import { fresh, ask, computerTurn, rankLabel, type State } from './engine';

export function GoFish({onBack}: {onBack:()=>void}) {const confirmNew=useConfirm();
  const [game,setGame]=usePersistentState<State>('arcade:go-fish:v1',fresh);
  useEffect(()=>{
    if(game.phase!=='playing'||game.turn!==1)return;
    const timer=setTimeout(()=>setGame(s=>computerTurn(s)),computerDelay(550));
    return()=>clearTimeout(timer);
  },[game,setGame]);

  const human=game.phase==='playing'&&game.turn===0;
  const askRank=(rank:number)=>setGame(s=>ask(s,rank));
  const drag=useCardDrag<number>((rank,target)=>{if(target==='ask')askRank(rank)});
  const ranks=[...new Set(game.hands[0].map(c=>c.rank))].sort((a,b)=>a-b);

  return <main className="arc-game">
    <LearningTip tip={()=>game.phase!=='playing'?'Review the books collected and start another game.':!human?null:(()=>{
      const rank=[...ranks].sort((a,b)=>game.hands[0].filter(c=>c.rank===b).length-game.hands[0].filter(c=>c.rank===a).length)[0];
      return rank===undefined?'Wait for your next card.':'Consider asking for '+rankLabel(rank)+'. You hold this rank and collecting four completes a book.';
    })()}/>
    {game.phase==='playing'&&game.turn===1&&<Thinking />}
    <section className="fish-table">
      <div className="arc-info" {...drag.target('ask',human)}>
        <h2>Computer</h2>
        <p>{game.hands[1].length} cards · Books: {game.books[1].map(rankLabel).join(', ')||'none'}</p>
      </div>
      <div className="arc-info">
        <h2>Your hand</h2>
        <div className="fish-cards" role="group" aria-label="Your ranks">
          {ranks.map(rank=>{
            const count=game.hands[0].filter(c=>c.rank===rank).length;
            return <button type="button" className="fish-rank" {...drag.source(rank,human)}
              key={rank} disabled={!human} onClick={()=>askRank(rank)}
              aria-label={'Ask for '+rankLabel(rank)+', '+count+' in hand'}>
              {rankLabel(rank)} <small>×{count}</small>
            </button>;
          })}
        </div>
        {human&&<p className="card-drop-hint">Choose a rank to ask for it, or drag it to the computer.</p>}
        <p>Your books: {game.books[0].map(rankLabel).join(', ')||'none'}</p>
      </div>
    </section>
    <div className="arc-message" aria-live="polite">{game.message}</div>
    {game.phase==='done'&&<strong className="arc-message" aria-live="polite">Final score: {game.books[0].length} – {game.books[1].length}</strong>}
    <GameAction result={game.phase==='done'?game.books[0].length===game.books[1].length?'Draw':game.books[0].length>game.books[1].length?'You win!':'Computer wins':null}
      victory={game.books[0].length>game.books[1].length}
      detail={'Books: '+game.books.map(b=>b.length).join(' – ')} className="arc-secondary"
      onClick={async()=>{if(game.phase==='done'||await confirmNew('Start a new Go Fish game?','New game'))setGame(fresh())}}>New game</GameAction>
    <div className="arc-score">Your books: {game.books[0].length} · Computer books: {game.books[1].length} · Deck: {game.deck.length}</div>
  </main>;
}
