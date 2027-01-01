import {categories,score,upperBonus,upperGoal,upperTotal,type Card,type Category} from './engine';

const pips=['','⚀','⚁','⚂','⚃','⚄','⚅'];
export const rollsLeft=(n:number)=>n===1?'1 roll left.':n+' rolls left.';

/** `locked` keeps a control in place, and its focus, while it cannot be used for a moment. */
type Use={locked?:boolean};

export function Dice({label='Dice',dice,held,disabled,locked,onHold}:Use&{
  label?:string;dice:readonly number[];held:readonly boolean[];disabled:boolean;onHold:(i:number)=>void;
}){
  return <div className="yh-dice" role="group" aria-label={label}>{dice.map((n,i)=><button type="button" key={i} aria-pressed={held[i]} aria-label={`Die ${i+1}, ${n||'not rolled'}${held[i]?', held':''}`}
    className={held[i]?'held':''} onClick={()=>{if(!locked)onHold(i);}} disabled={disabled} aria-disabled={locked||undefined}><span>{n?pips[n]:'?'}</span><small>{held[i]?'Held':'Die '+(i+1)}</small></button>)}</div>;
}

/** One player's card. With `dice`, each open category shows what it would score and can be chosen. */
export function Scorecard({label,card,last,dice,locked,onChoose}:Use&{
  label:string;card:Card;last?:Category;dice?:number[];onChoose?:(c:Category)=>void;
}){
  const {scores}=card,upper=upperTotal(card),bonus=upperBonus(card);
  function category(c:Category){
    const taken=scores[c],open=taken===undefined,preview=open&&dice?score(c,dice):null;
    const state=!open?(taken?'used':'zero'):preview===null?'':preview?'ready':'scratch';
    const value=!open?taken:preview===null?null:preview||'Take 0';
    // The name starts with the visible text, so voice control can use it.
    const name=c+(value===null?', open':typeof value==='number'?` ${value} ${value===1?'point':'points'}`:' '+value)+(open?'':', used');
    return <button type="button" key={c} className={[state,!open&&last===c&&'last'].filter(Boolean).join(' ')} aria-label={name+(!open&&last===c?', last scored':'')}
      disabled={preview===null} aria-disabled={locked||undefined} onClick={()=>{if(!locked)onChoose?.(c);}}><span>{c}</span> <b>{value}</b></button>;
  }
  return <div className="yh-scores" role="group" aria-label={label} tabIndex={-1}>
    {categories.slice(0,6).map(category)}
    <div className={'yh-bonus'+(bonus?' reached':'')}>
      <span>Upper bonus</span><b>{bonus?'✓ '+bonus:upper+'/'+upperGoal}</b>
      <i aria-hidden="true" style={{width:Math.min(100,upper/upperGoal*100)+'%'}}/>
    </div>
    {categories.slice(6).map(category)}
  </div>;
}
