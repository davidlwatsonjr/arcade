import {createContext, useContext, useId, useSyncExternalStore} from 'react';
import {createPortal} from 'react-dom';
import {overridesKey, readProfileSetting, subscribeProfile, writeProfileSetting} from '../cloud/profile';
import {earlySpadeLeadsKey} from '../games/spades/settings';
import {solitaireHintsKey} from '../games/solitaire/settings';
import {SaveBlocked} from '../cloud/local';

const choices=[{value:'easy',label:'Easy'},{value:'medium',label:'Medium'},{value:'hard',label:'Hard'}];
type GameSettingsValue='slow'|'normal'|'fast'|'default';
const names:Record<string,string>={'tic-tac-toe':'arcade.tictactoe.difficulty.v1','ultimate-tic-tac-toe':'arcade:ultimate-ttt:level','snake':'arcade:snake:speed','sudoku':'arcade:sudoku:check','sum-logic':'arcade:sum-logic:auto','sum-logic-challenge':'arcade:sum-logic:challenge'};
const computerGames=new Set(['spades','tonk','dominoes','chess','checkers','backgammon','chinese-checkers','hearts','blackjack','uno','go-fish','gin-rummy','euchre','cribbage','battleship','mancala','farkle','reversi']);
const cardGames=new Set(['spades','tonk','hearts','solitaire','blackjack','uno','go-fish','gin-rummy','euchre','cribbage','spider-solitaire','freecell-solitaire']);
export type GameOverrides=Record<string,{speed?:GameSettingsValue,drag?:boolean,learning?:boolean}>;
function saved<T>(key:string,fallback:T):T{try{const raw=readProfileSetting(key);return raw===null?fallback:JSON.parse(raw) as T}catch{return fallback}}
function updateSaved(key:string,value:unknown){writeProfileSetting(key,value,undefined)}
type Choice<T extends string | number>={value:T;label:string};
type ChoiceProps<T extends string | number>={label:string;value:T;options:readonly Choice<T>[];onChange:(v:T)=>void;disabled?:boolean};

export function SettingChoice<T extends string | number>({label,value,options,onChange,disabled}:ChoiceProps<T>){
 const name=useId();
 return <details className="game-setting-choice">
   <summary>{label}: <b>{options.find(option=>option.value===value)?.label??value}</b></summary>
   <div role="group" aria-label={label} className="game-setting-values">
     {options.map(option=><label key={option.value}><input type="radio" name={name} checked={option.value===value} disabled={disabled}
       onChange={()=>onChange(option.value)}/>{option.label}</label>)}
   </div>
 </details>;
}
export const GameSetupHost=createContext<HTMLDivElement|null>(null);
// Deal/puzzle variants belong to the active save, not profile preferences.
export function GameSetupChoice<T extends string | number>(props:ChoiceProps<T>){
 const host=useContext(GameSetupHost),blocked=useContext(SaveBlocked);
 return host?createPortal(<SettingChoice {...props} disabled={blocked||props.disabled}/>,host):null;
}
function Check({label,checked,onChange,disabled,title}:{label:string;checked:boolean;onChange:(checked:boolean)=>void;disabled?:boolean;title?:string}){
 return <label className="game-setting-check" title={title}><input type="checkbox" checked={checked} disabled={disabled} onChange={e=>onChange(e.target.checked)}/>{label}</label>;
}
export function GameSettings({slug,host,disabled,learning,setLearning,dragAvailable}:{slug:string;host:(el:HTMLDivElement|null)=>void;disabled:boolean;dragAvailable:boolean;learning:boolean;setLearning:(value:boolean)=>void}){
 useSyncExternalStore(subscribeProfile, () => JSON.stringify([...Object.values(names), overridesKey, earlySpadeLeadsKey, solitaireHintsKey].map(key => readProfileSetting(key))));
 const current=saved<GameOverrides>(overridesKey,{})?.[slug]??{};
 const setOverride=(patch:Partial<GameOverrides[string]>)=>writeProfileSetting<GameOverrides>(overridesKey,all=>({...all,[slug]:{...all[slug],...patch}}),{});
 const check=(key:string,label:string,fallback:boolean)=> <Check label={label} checked={saved(key,fallback)} onChange={v=>updateSaved(key,v)}/>;
 return <fieldset className="game-menu-settings" disabled={disabled} aria-busy={disabled||undefined} title={disabled?"Checking account settings…":undefined}>
  <legend>Settings {disabled&&<span className="account-spinner" aria-hidden="true"/>}</legend>
  <Check label="Learning Mode" checked={learning} onChange={setLearning}/>
  <div ref={host} className="game-setup-options"/>
  {(slug==='tic-tac-toe'||slug==='ultimate-tic-tac-toe')&&<SettingChoice label="Difficulty" value={saved(names[slug],'medium')} onChange={v=>updateSaved(names[slug],v)} options={choices}/>}
  {slug==='snake'&&<SettingChoice label="Speed" value={saved(names[slug],'normal')} onChange={v=>updateSaved(names[slug],v)}
    options={[{value:'slow',label:'Slow'},{value:'normal',label:'Normal'},{value:'fast',label:'Fast'}]}/>}
  {slug==='sudoku'&&check(names[slug],'Show mistakes',true)}
  {slug==='sum-logic'&&<>{check(names[slug],'Auto-erase completed lines',false)}{check(names['sum-logic-challenge'],'Three-life challenge',false)}</>}
  {slug==='spades'&&check(earlySpadeLeadsKey,'Allow leading unbroken spades',false)}
  {slug==='solitaire'&&check(solitaireHintsKey,'Enable hints',false)}
  {computerGames.has(slug)&&<SettingChoice label="Computer pacing" value={current.speed||'default'} onChange={v=>setOverride({speed:v})}
    options={[{value:'default',label:'Use general setting'},{value:'slow',label:'Slow'},{value:'normal',label:'Normal'},{value:'fast',label:'Fast'}]}/>}
  {cardGames.has(slug)&&<Check label="Enable dragging" checked={dragAvailable&&current.drag!==false} disabled={!dragAvailable} title={!dragAvailable?"Dragging is disabled in Arcade-wide Gameplay settings":undefined} onChange={drag=>setOverride({drag})}/>}
 </fieldset>;
}
