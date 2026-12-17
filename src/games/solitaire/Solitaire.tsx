import { GameAction } from '../../components/GameFeedback';
import {spokenCard} from '../../accessibility/cardSpeech';
import { useCardDrag } from '../../hooks/useCardDrag';
import {useRef, useState, type MouseEvent} from 'react';import {usePersistentState} from '../../hooks/usePersistentState';import {fresh,reveal,move,symbol,label,type Card,type State,type Pile,type Suit} from './engine';
const suits:Suit[]=['S','H','D','C'];
function Face({card}:{card:Card}){return <span className={'sol-face '+(card.suit==='H'||card.suit==='D'?'red':'')}><span>{label(card.rank)}{symbol(card.suit)}</span><b>{symbol(card.suit)}</b></span>}
export function Solitaire({onBack}:{onBack:()=>void}){const[game,setGame]=usePersistentState<State>('arcade:solitaire:v1',fresh);const[selected,setSelected]=useState<Pile|null>(null);
const lastClick = useRef<{id:string; time:number} | null>(null);
function clickCard(event: MouseEvent, source: Pile, card?: Card) {
  const previous = lastClick.current;
  lastClick.current = null;
  if (card && event.detail > 0) {
    // Touch browsers can report both taps as single clicks.
    const repeated = previous?.id === card.id &&
      (event.detail === 2 || event.timeStamp - previous.time <= 350);
    if (repeated && selected?.kind === source.kind && selected.index === source.index &&
        selected.offset === source.offset) {
      const next = move(game, source, {kind:'foundation', index:suits.indexOf(card.suit)});
      if (next !== game) {
        setGame(next);
        setSelected(null);
        return;
      }
    } else {
      lastClick.current = {id:card.id, time:event.timeStamp};
    }
  }
  act(source);
}
function act(p:Pile){if(selected){const next=move(game,selected,p);if(next!==game){setGame(next);setSelected(null);return}if(p.kind==='tableau'&&selected.kind==='tableau'&&p.index===selected.index){setSelected(null);return}}if(p.kind==='waste'&&game.waste.length||p.kind==='tableau'&&game.tableau[p.index][p.offset??game.tableau[p.index].length-1]?.up||p.kind==='foundation'&&game.foundations[suits[p.index]].length)setSelected(p);else setSelected(null)}
type DragValue=Pile|{kind:'stock'};
const drag=useCardDrag<DragValue>((from,target)=>{
 if(from.kind==='stock'){if(target==='waste')setGame(reveal);return}
 const [kind,index]=target.split(':');
 if(kind!=='tableau'&&kind!=='foundation')return;
 const dst:Pile={kind,index:Number(index)};
 setGame(old=>move(old,from,dst));setSelected(null);
});
const completed=suits.every(s=>game.foundations[s].length===13);
return <main className="arc-game arc-wide solitaire-game"><div className="arc-score">Moves {game.moves} · Games won {game.wins}</div><div className="sol-top"><button {...drag.source({kind:'stock'},game.stock.length>0||game.waste.length>0)} className="sol-slot sol-stock" onClick={()=>{setGame(g=>reveal(g));setSelected(null)}} aria-label="Draw from stock">{game.stock.length?'✦':game.waste.length?'↻':'—'}</button><button {...drag.target('waste')} {...drag.source({kind:'waste',index:0},game.waste.length>0)} className={'sol-slot '+(selected?.kind==='waste'?'selected':'')} aria-label={game.waste.length?'Waste: '+spokenCard(game.waste[game.waste.length-1].rank,game.waste[game.waste.length-1].suit):'Empty waste'} onClick={event=>clickCard(event,{kind:'waste',index:0},game.waste[game.waste.length-1])}>{game.waste.length?<Face card={game.waste[game.waste.length-1]}/>:null}</button><div className="sol-spacer"/>{suits.map((s,i)=><button {...drag.target('foundation:'+i)} {...drag.source({kind:'foundation',index:i},game.foundations[s].length>0)} key={s} className={'sol-slot '+(selected?.kind==='foundation'&&selected.index===i?'selected':'')} onClick={()=>act({kind:'foundation',index:i})} aria-label={'Foundation '+symbol(s)+(game.foundations[s].length?', '+spokenCard(game.foundations[s][game.foundations[s].length-1].rank,s):', empty')}>{game.foundations[s].length?<Face card={game.foundations[s][game.foundations[s].length-1]}/>:symbol(s)}</button>)}</div><div className="sol-tableau">{game.tableau.map((pile,col)=><div {...drag.target('tableau:'+col)} className="sol-column" key={col}><button className="sol-empty" onClick={()=>act({kind:'tableau',index:col})} aria-label={'Empty tableau '+(col+1)}/>{pile.map((card,i)=><button {...drag.source({kind:'tableau',index:col,offset:i},card.up)} style={{top:i*27}} key={card.id} className={'sol-table-card '+(card.up?'':'down')+' '+(selected?.kind==='tableau'&&selected.index===col&&selected.offset===i?'selected':'')} onClick={event=>clickCard(event,{kind:'tableau',index:col,offset:i},card)} disabled={!card.up} aria-label={card.up?spokenCard(card.rank,card.suit):'Face down card'}>{card.up?<Face card={card}/>:<span>✦</span>}</button>)}</div>)}</div><div className="arc-message" aria-live="polite">{completed?'You won!':selected?'Now choose a destination':'Select a card or draw from the deck'}</div><GameAction inProgress={game.moves > 0} result={completed ? 'You win!' : null} victory={true} className="play arc-action" onClick={()=>{setGame(fresh(Math.random,game.wins));setSelected(null)}}>New deal</GameAction></main>}
