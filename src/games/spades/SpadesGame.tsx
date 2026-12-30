import {useConfirm} from '../../components/confirm';
import { LearningTip } from '../../learning/Learning';
import { spadesTip } from '../../learning/hints';
import { GameAction, Thinking } from '../../components/GameFeedback';
import { useProfileState } from '../../hooks/useProfileState';
import {computerDelay} from '../../accessibility/preferences';
import {spokenCard} from '../../accessibility/cardSpeech';
import { useCardDrag } from '../../hooks/useCardDrag';
import { useEffect, useRef, useState } from 'react';
import { usePersistentState } from '../../hooks/usePersistentState';
import { bidForComputer, cardForComputer, cardId, cardLabel, legalCards, nextHand, placeBid, playCard, resolveTrick, SEAT_NAMES, sortHand, startHand, type Card, type Seat } from './engine';
import { earlySpadeLeadsKey } from './settings';

type Props = { onBack: () => void };
const symbols = {S:'♠',H:'♥',D:'♦',C:'♣'} as const;

function PlayingCard({card,enabled=false,onClick,small=false,dragProps={}}: {card:Card;enabled?:boolean;onClick?:()=>void;small?:boolean;dragProps?:React.HTMLAttributes<HTMLButtonElement>}){
  const red = card.suit==='H'||card.suit==='D';
  return <button {...dragProps} type="button" className={`sp-card ${red?'red':'black'} ${small?'small':''} ${enabled?'selectable':''}`} onClick={onClick} disabled={!enabled} aria-label={spokenCard(cardLabel(card).slice(0,-1),card.suit)}>
    <span className="sp-corner">{cardLabel(card).slice(0,-1)}<span>{symbols[card.suit]}</span></span>
    <span className="sp-symbol">{symbols[card.suit]}</span>
  </button>;
}

export function SpadesGame({onBack}:Props) {const ask=useConfirm();
  const [game,setGame] = usePersistentState('arcade.spades.match.v1', () => startHand());
  const [earlySpadeLeads] = useProfileState(earlySpadeLeadsKey, false);
  const [selectedBid,setSelectedBid] = useState<number | null>(null);
  const tableRef = useRef<HTMLDivElement>(null);
  const handRef = useRef<HTMLElement>(null);
  const returnToTable = useRef(false);
  const [dealRevision,setDealRevision] = useState(0);
  const humanTurn = game.currentPlayer===0;
  const canBid = game.stage==='bidding' && humanTurn;

  // Follow a meaningful phase change, never each bid selection or computer move.
  useEffect(()=>{
    if(!canBid&&!returnToTable.current)return;
    let frame=0;
    let observer:MutationObserver|undefined;
    const blocked=()=>document.hidden||document.body.style.position==='fixed'||
      document.documentElement.classList.contains('arcade-screensaver-open')||
      !!document.querySelector('dialog[open], [aria-modal="true"], #game-menu[aria-expanded="true"]');
    const stop=()=>{
      observer?.disconnect();
      document.removeEventListener('visibilitychange',schedule);
    };
    function schedule(){
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        if(blocked()){
          if(!observer){
            observer=new MutationObserver(schedule);
            observer.observe(document.documentElement,{subtree:true,childList:true,attributes:true,
              attributeFilter:['open','aria-modal','aria-expanded','class','style']});
            document.addEventListener('visibilitychange',schedule);
          }
          return;
        }
        stop();
        const behavior=window.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
        if(canBid){
          handRef.current?.scrollIntoView({block:'start',inline:'nearest',behavior});
        }else{
          returnToTable.current=false;
          // The confirmation button disappears; restore a logical keyboard destination.
          if(document.activeElement===document.body)tableRef.current?.focus({preventScroll:true});
          window.scrollTo({top:0,behavior});
        }
      });
    }
    schedule();
    return()=>{cancelAnimationFrame(frame);stop()};
  },[canBid,game.handNumber,dealRevision]);
  useEffect(()=>{
    if(game.stage==='bidding' && !humanTurn){
      const timer=window.setTimeout(()=>setGame(s=>s.stage==='bidding' && s.currentPlayer!==0 ? placeBid(s,s.currentPlayer,bidForComputer(s.hands[s.currentPlayer])) : s),computerDelay(550));
      return ()=>window.clearTimeout(timer);
    }
    if(game.stage==='playing' && !humanTurn){
      const timer=window.setTimeout(()=>setGame(s=>s.stage==='playing' && s.currentPlayer!==0 ? playCard(s,s.currentPlayer,cardForComputer(s,s.currentPlayer,earlySpadeLeads),earlySpadeLeads) : s),computerDelay(650));
      return ()=>window.clearTimeout(timer);
    }
    if(game.stage==='trick-end'){
      const timer=window.setTimeout(()=>setGame(s=>resolveTrick(s)),computerDelay(1100,'trick'));
      return ()=>window.clearTimeout(timer);
    }
  },[game.stage,game.currentPlayer,game.trick.length,game.handNumber,humanTurn,setGame,earlySpadeLeads]);
  const selectable=game.stage==='playing' && humanTurn?legalCards(game.hands[0],game.trick,game.spadesBroken,earlySpadeLeads):[];
  const playHuman=(card:Card)=>setGame(s=>playCard(s,0,card,earlySpadeLeads));
  const drag=useCardDrag<Card>((card,target)=>{if(target==='trick')playHuman(card)});
  const bidHuman=()=>{
    if(selectedBid===null||!canBid)return;
    returnToTable.current=true;
    setGame(s=>placeBid(s,0,selectedBid));
    setSelectedBid(null);
  };
  const newGame=async()=>{
    if(!await ask('Start a fresh Spades match? Current match progress will be replaced.','New match'))return;
    setSelectedBid(null);
    returnToTable.current=false;
    setDealRevision(n=>n+1);
    setGame(startHand());
    tableRef.current?.focus({preventScroll:true});
  };
  const seatInfo=(seat:Seat)=>
    <div className={`sp-player ${seat===0?'sp-player-you':''} ${game.currentPlayer===seat&&game.stage!=='hand-end'&&game.stage!=='game-over'?'active':''}`}>
      <span className="sp-avatar">{seat===0?'YOU':seat===2?'★':seat===1?'W':'E'}</span>
      <div className="sp-player-meta"><strong>{SEAT_NAMES[seat]}</strong><small>{seat===0||seat===2?'YOUR TEAM':'OPPONENTS'}</small><span>Bid: {game.bids[seat]===null?'—':game.bids[seat]===0?'Nil':game.bids[seat]} · Tricks: {game.tricks[seat]}</span></div>
      {seat!==0&&<div className="sp-card-count">{game.hands[seat].length} cards</div>}
    </div>;
  const stateText = game.stage==='bidding' ? (humanTurn?'Choose your bid':'Computer is bidding…')
    :game.stage==='playing' ? (humanTurn?'Your turn — choose a highlighted card':`${SEAT_NAMES[game.currentPlayer]} is thinking…`)
    :game.stage==='trick-end' ? `${SEAT_NAMES[game.lastWinner ?? 0]} wins the trick`
    :game.stage==='hand-end' ? 'Hand complete — review your scores'
    :`Match complete — ${game.summary?.winner===0?'Your team wins!':'Opponents win!'}`;
  return <main data-resolving={game.stage==='trick-end'} className="spades-game"><LearningTip tip={()=>spadesTip(game,earlySpadeLeads,selectedBid)}/>{(game.stage==='bidding'||game.stage==='playing')&&!humanTurn && <Thinking />}
    <div className="sp-meta"><span>Hand {game.handNumber}</span><span>Trick {Math.min(game.trickNumber+1,13)} of 13</span><span>Dealer: {SEAT_NAMES[game.dealer]}</span><span>{earlySpadeLeads?'♠ May lead at any time':game.spadesBroken?'♠ Spades broken':'♠ Not broken'}</span></div>
    <div className="sp-table" ref={tableRef} tabIndex={-1} role="group" aria-label="Four-player spades table">
      <div className="sp-north">{seatInfo(2)}</div><div className="sp-west">{seatInfo(1)}</div>
      <div className="sp-center"><div className="sp-felt" {...drag.target('trick',game.stage==='playing'&&humanTurn)}><div className="sp-played north">{game.trick.filter(p=>p.seat===2).map(p=><PlayingCard key="north" card={p.card} small/>)}</div><div className="sp-played west">{game.trick.filter(p=>p.seat===1).map(p=><PlayingCard key="west" card={p.card} small/>)}</div><div className="sp-felt-icon">♠</div><div className="sp-played east">{game.trick.filter(p=>p.seat===3).map(p=><PlayingCard key="east" card={p.card} small/>)}</div><div className="sp-played south">{game.trick.filter(p=>p.seat===0).map(p=><PlayingCard key="south" card={p.card} small/>)}</div></div></div>
      <div className="sp-east">{seatInfo(3)}</div><div className="sp-south">{seatInfo(0)}</div>
    </div>
    <div className="sp-turn-area" data-bid-ready={canBid}>
    {(game.stage==='playing'||game.stage==='bidding'||game.stage==='trick-end')&&<section ref={handRef} className="sp-hand" data-bidding={game.stage==='bidding'}><h2>Your hand <span>{game.hands[0].length} cards</span></h2><div className="sp-hand-scroll" role="group" aria-label="Your cards">{sortHand(game.hands[0]).map(card=>{
      const enabled=selectable.some(c=>cardId(c)===cardId(card));
      return <PlayingCard key={cardId(card)} card={card} enabled={enabled} onClick={()=>playHuman(card)} dragProps={drag.source(card,enabled)}/>;
    })}</div></section>}
    {canBid&&<div className="sp-bidding">
      <h2>Place your bid</h2>
      <p>How many of the 13 tricks will you personally win? Your bid combines with your partner's. Nil means you'll take none.</p>
      <div className="sp-bid-options">{Array.from({length:14},(_,n)=><button key={n} type="button" className={selectedBid===n?'chosen':''} onClick={()=>setSelectedBid(n)} aria-pressed={selectedBid===n}>{n===0?'Nil':n}</button>)}</div>
      <button className="play sp-bid-submit" onClick={bidHuman} disabled={selectedBid===null}>{selectedBid===null?'Confirm bid':`Confirm ${selectedBid===0?'Nil':selectedBid} bid →`}</button>
    </div>}
    <div className="sp-message" role="status" aria-live="polite">{stateText}{game.stage==='playing'&&humanTurn&&<small>Tap or drag a highlighted card. Follow suit when able.</small>}</div>
    <div className="sr-only extra-announcement" role="status">{game.trick.map(p=>SEAT_NAMES[p.seat]+' played '+spokenCard(cardLabel(p.card).slice(0,-1),p.card.suit)).join('; ')}</div>

    {(game.stage==='hand-end'||game.stage==='game-over')&&game.summary&&<section className="sp-summary"><h2>{game.stage==='game-over'?(game.summary.winner===0?'🏆 You won the match!':'The opponents won this match'):`Hand ${game.handNumber} complete`}</h2><GameAction result={game.stage==='game-over'||game.stage==='hand-end' ? game.stage==='hand-end'?'Hand complete':game.summary.winner===0?'Your team wins!':'Opponents win' : null} victory={game.summary.winner===0} detail={'Your team '+game.scores[0]+' · Opponents '+game.scores[1]} className="play" onClick={()=>game.stage==='game-over'?setGame(startHand()):setGame(s=>nextHand(s))}>{game.stage==='game-over'?'Play a new match':'Deal next hand'} →</GameAction><div className="sp-summary-grid">{game.summary.scores.map((entry,i)=><div key={i}><h3>{i===0?'Your team':'Opponents'}</h3><div>Bid: {entry.contract} · Made: {entry.contractTricks}</div><div>Overtricks: {entry.bagsEarned} · Nil: {entry.nilBonus>0?'+':''}{entry.nilBonus}</div><div>Bag penalty: -{entry.bagPenalty}</div><strong>{entry.points>0?'+':''}{entry.points} points</strong></div>)}</div></section>}
    <div className="sp-match-footer">
      <div className="sp-scoreline" role="group" aria-label="Match scoreboard">
        <div><span>YOU + PARTNER</span><strong>{game.scores[0]}</strong><small>{game.bags[0]} / 10 bags</small></div>
        <div className="sp-score-divider" aria-hidden="true">VS</div>
        <div><span>WEST + EAST</span><strong>{game.scores[1]}</strong><small>{game.bags[1]} / 10 bags</small></div>
      </div>
      {game.stage!=='game-over'&&<GameAction onClick={newGame}>New match</GameAction>}
    </div>
    </div>
  </main>;
}
