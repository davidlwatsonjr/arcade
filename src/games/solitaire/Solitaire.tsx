import {useConfirm} from '../../components/confirm';
import {GameSetupChoice} from '../../settings/GameSettings';
import { LearningTip } from '../../learning/Learning';
import { GameAction, SoloMenu } from '../../components/GameFeedback';
import {spokenCard} from '../../accessibility/cardSpeech';
import { useCardDrag } from '../../hooks/useCardDrag';
import {useContext, useEffect, useMemo, useRef, useState, type MouseEvent} from 'react';
import {usePersistentState} from '../../hooks/usePersistentState';
import {createPortal} from 'react-dom';
import {SaveBlocked} from '../../cloud/local';
import {useProfileState} from '../../hooks/useProfileState';
import {solitaireHintsKey} from './settings';
import {SolitaireStatistics,clock} from './Statistics';
import './solitaire.css';
import {fresh,newDeal,reveal,move,changeDrawCount,foundationSlots,foundationMoves,isStarted,isComplete,undo,canUndo,hint,autoComplete,symbol,label,type Hint,type Card,type State,type Pile} from './engine';

function Face({card}:{card:Card}) {
  return <span className={'sol-face '+(card.suit==='H'||card.suit==='D'?'red':'')}>
    <span>{label(card.rank)}{symbol(card.suit)}</span><b>{symbol(card.suit)}</b>
  </span>;
}

export function Solitaire({onBack}:{onBack:()=>void}) {const ask=useConfirm();
  const [game,setGame] = usePersistentState<State>('arcade:solitaire:v1',fresh);
  const [selected,setSelected] = useState<Pile|null>(null);
  const [hintsEnabled] = useProfileState(solitaireHintsKey,false);
  const [shownHint,setShownHint] = useState<Hint|null>(null);
  const [hintMessage,setHintMessage] = useState('');
  const [showStats,setShowStats] = useState(false);
  const lastTap = useRef<{id:string; source:Pile; time:number}|null>(null);
  const slots = foundationSlots(game);
  const soloMenu = useContext(SoloMenu);
  const blocked = useContext(SaveBlocked);
  const drawCount = game.drawCount ?? 1;
  const nextDraw = drawCount===1 ? 3 : 1;
  const completed = isComplete(game);
  const started = isStarted(game);
  const autoAvailable=useMemo(()=>autoComplete(game)!==game,
    [game.stock,game.waste,game.tableau,game.foundations,game.foundationSlots,game.drawCount]);
  const activeHint=hintsEnabled?shownHint:null;
  function clearHint() { setShownHint(null); setHintMessage(''); }
  function clearInteraction() { lastTap.current=null; setSelected(null); clearHint(); }
  function displayHint() {
    const next=hint(game);
    clearInteraction();
    setShownHint(next);
    if (!next) setHintMessage('No useful move found.');
    else if (next.kind==='draw') setHintMessage(game.stock.length?'Draw from the stock.':'Recycle the waste.');
    else {
      const {src,dst}=next;
      const card=src.kind==='waste'?game.waste.at(-1):game.tableau[src.index][src.offset??game.tableau[src.index].length-1];
      const label=card?spokenCard(card.rank,card.suit):'Highlighted card';
      setHintMessage('Move '+label+' to '+(dst.kind==='foundation'?'foundation ':'column ')+(dst.index+1)+'.');
    }
  }
  function highlight(p:Pile) {
    if (activeHint?.kind!=='move') return undefined;
    const {src,dst}=activeHint;
    const matches=(a:Pile,b:Pile)=>a.kind===b.kind&&a.index===b.index;
    if (matches(src,p) && (p.kind!=='tableau' || p.offset===(src.offset??game.tableau[p.index].length-1))) return 'source';
    if (matches(dst,p) && (p.kind!=='tableau' || p.offset===(game.tableau[p.index].length?game.tableau[p.index].length-1:undefined))) return 'destination';
    return undefined;
  }
  const seconds = game.seconds ?? 0;
  useEffect(()=>{
    if (!started || completed || blocked) return;
    const timer = window.setInterval(()=>{
      if (document.hidden ||
          document.documentElement.classList.contains('arcade-screensaver-open') ||
          document.querySelector('dialog[open], [aria-modal="true"], #game-menu[aria-expanded="true"]')) return;
      setGame(old=>({...old,seconds:(old.seconds??0)+1}));
    },1000);
    return ()=>clearInterval(timer);
  },[started,completed,blocked,setGame]);

  useEffect(()=>{ if (!hintsEnabled) clearHint(); },[hintsEnabled]);

  async function switchDrawCount() {
    if (started && !completed && !await ask('Start a new '+nextDraw+'-card draw deal? Current progress will be lost.','New deal')) return;
    clearInteraction();
    setGame(old=>changeDrawCount(old,nextDraw));
  }

  function act(p:Pile):boolean {
    lastTap.current = null;
    clearHint();
    if (selected) {
      const next = move(game,selected,p);
      if (next!==game) {
        setGame(next);
        setSelected(null);
        return true;
      }
      if (p.kind===selected.kind && p.index===selected.index) {
        setSelected(null);
        return false;
      }
    }
    const suit = slots[p.index];
    if ((p.kind==='waste' && game.waste.length) ||
        (p.kind==='tableau' && game.tableau[p.index][p.offset ?? game.tableau[p.index].length-1]?.up) ||
        (p.kind==='foundation' && suit)) setSelected(p);
    else setSelected(null);
    return false;
  }

  function clickCard(event:MouseEvent, source:Pile, card?:Card) {
    const previous = lastTap.current;
    const pointer = event.nativeEvent as MouseEvent['nativeEvent'] & {pointerType?:string};
    // Mobile browsers can report both taps as individual clicks.
    const isPointer = event.detail>0 || pointer.pointerType==='touch' || pointer.pointerType==='pen';
    const repeated = isPointer && card && previous?.id===card.id &&
      previous.source.kind===source.kind && previous.source.index===source.index &&
      previous.source.offset===source.offset &&
      (event.detail===2 || event.timeStamp-previous.time<=500);
    if (repeated) {
      const index = foundationMoves(game,source)[0];
      if (index!==undefined) {
        lastTap.current = null;
        clearHint();
        setGame(move(game,source,{kind:'foundation',index}));
        setSelected(null);
        return;
      }
    }
    const moved = act(source);
    if (!moved && card && isPointer) {
      lastTap.current = {id:card.id,source,time:event.timeStamp};
    }
  }

  type DragValue = Pile | {kind:'stock'};
  const drag = useCardDrag<DragValue>((from,target) => {
    clearInteraction();
    if (from.kind==='stock') {
      if (target==='waste') setGame(reveal);
      setSelected(null);
      return;
    }
    const [kind,index] = target.split(':');
    if (kind!=='tableau' && kind!=='foundation') return;
    setGame(old => move(old,from,{kind,index:Number(index)}));
    setSelected(null);
  });

  const waste = game.waste.at(-1);
  const covered = drawCount===3 ? game.waste.slice(-3,-1) : [];
  const elapsed = clock(seconds);
  return <main className="arc-game arc-wide solitaire-game"><LearningTip tip={()=>completed?'All cards are home. Start another deal to practice revealing hidden cards.':(()=>{const h=hint(game);if(!h)return 'No suggested move. Review the exposed cards or undo a move.';if(h.kind==='draw')return 'Draw or recycle the stock to expose a new playable waste card.';const c=h.src.kind==='waste'?game.waste.at(-1):game.tableau[h.src.index][h.src.offset??game.tableau[h.src.index].length-1];return 'Move '+(c?label(c.rank)+symbol(c.suit):'the card')+' from '+(h.src.kind==='waste'?'the waste':'tableau column '+(h.src.index+1))+' to '+(h.dst.kind==='foundation'?'foundation '+(h.dst.index+1):'tableau column '+(h.dst.index+1))+'. '+(h.dst.kind==='foundation'?'Foundations build upward in suit.':'Build down in alternating colors and try to uncover cards.');})()}/>
    <div className="arc-score sol-score">
      <span>Moves <strong>{game.moves}</strong></span>
      <span>Score <strong>{game.score??0}</strong></span>
      <span>Wins <strong>{game.wins}</strong></span>
      <span className="sol-draw-count">Draw {drawCount}</span>
      <span className="game-timer" aria-label={'Time '+elapsed}>{elapsed}</span>
    </div>
    <GameSetupChoice label="Draw mode" value={drawCount} options={([1,3] as const).map(value=>({value,label:value+"-card draw"}))} onChange={switchDrawCount}/>
    {soloMenu && createPortal(<>
      {!completed && <button type="button" disabled={blocked || !canUndo(game)} onClick={()=>{
        clearInteraction(); setGame(undo);
      }}>Undo</button>}
      {hintsEnabled&&!completed && <button type="button" disabled={blocked} onClick={displayHint}>Hint</button>}
      {autoAvailable && <button type="button" disabled={blocked} onClick={()=>{
        clearInteraction(); setGame(autoComplete);
      }}>Auto-complete</button>}
      <button type="button" onClick={()=>setShowStats(true)}>Statistics</button>
    </>, soloMenu)}
    {showStats && <SolitaireStatistics state={game} onClose={()=>{
      setShowStats(false); document.getElementById('game-menu')?.focus();
    }}/>}
    <div className="sol-top">
      <button {...drag.source({kind:'stock'},game.stock.length>0||game.waste.length>0)}
        className="sol-slot sol-stock" data-hint={activeHint?.kind==='draw'?'source':undefined}
        onClick={()=>{ clearInteraction(); setGame(reveal); }} aria-label="Draw from stock">{game.stock.length?'✦':game.waste.length?'↻':'—'}</button>
      <button {...drag.target('waste')} {...drag.source({kind:'waste',index:0},!!waste)}
        className={'sol-slot '+(drawCount===3?'sol-waste-three ':'')+(selected?.kind==='waste'?'selected':'')}
        data-hint={highlight({kind:'waste',index:0})}
        aria-label={waste?'Waste: '+spokenCard(waste.rank,waste.suit):'Empty waste'}
        onClick={event=>clickCard(event,{kind:'waste',index:0},waste)}>
        {waste && (drawCount===3 ? <span className="sol-waste-fan">
          {covered.map(card=><span key={card.id} className={'sol-waste-peek '+(card.suit==='H'||card.suit==='D'?'red':'')}>
            <span>{label(card.rank)}</span><span>{symbol(card.suit)}</span>
          </span>)}
          <span className="sol-waste-front"><Face card={waste}/></span>
        </span> : <Face card={waste}/>) }
      </button>
      <div className="sol-spacer"/>
      {slots.map((suit,i)=>{
        const card = suit ? game.foundations[suit].at(-1) : undefined;
        return <button {...drag.target('foundation:'+i)} {...drag.source({kind:'foundation',index:i},!!card)}
          key={i} className={'sol-slot '+(selected?.kind==='foundation'&&selected.index===i?'selected':'')}
          data-hint={highlight({kind:'foundation',index:i})}
          onClick={()=>act({kind:'foundation',index:i})}
          aria-label={'Foundation '+(i+1)+(card?', '+spokenCard(card.rank,card.suit):', empty')}>
          {card?<Face card={card}/>:<span aria-hidden="true">A</span>}
        </button>;
      })}
    </div>
    <div className="sol-tableau">
      {game.tableau.map((pile,col)=><div {...drag.target('tableau:'+col)} className="sol-column" key={col}>
        <button className="sol-empty" data-hint={highlight({kind:'tableau',index:col})} onClick={()=>act({kind:'tableau',index:col})} aria-label={'Empty tableau '+(col+1)}/>
        {pile.map((card,i)=><button {...drag.source({kind:'tableau',index:col,offset:i},card.up)}
          data-hint={highlight({kind:'tableau',index:col,offset:i})}
          style={{top:i*27}} key={card.id}
          className={'sol-table-card '+(card.up?'':'down')+' '+(selected?.kind==='tableau'&&selected.index===col&&selected.offset===i?'selected':'')}
          onClick={event=>clickCard(event,{kind:'tableau',index:col,offset:i},card)}
          disabled={!card.up} aria-label={card.up?spokenCard(card.rank,card.suit):'Face down card'}>
          {card.up?<Face card={card}/>:<span>✦</span>}
        </button>)}
      </div>)}
    </div>
    <div className="arc-message" aria-live="polite">{completed?'You won!':hintsEnabled&&hintMessage?hintMessage:selected?'Now choose a destination':'Select a card or draw from the deck'}</div>
    <GameAction inProgress={started} detail={'Score '+(game.score??0)+' · '+game.moves+' moves · '+elapsed} result={completed?'You win!':null} victory={true}
      className="play arc-action" onClick={()=>{
        clearInteraction(); setGame(old=>newDeal(old));
      }}>New deal</GameAction>
  </main>;
}
