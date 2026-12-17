import {CustomSelect} from '../components/CustomSelect';
import {useState,useSyncExternalStore} from 'react';
import {overridesKey, readProfileSetting, subscribeProfile, writeProfileSetting} from '../cloud/profile';
import type {Game} from '../lobby/organize';
import {earlySpadeLeadsKey} from '../games/spades/settings';
import {solitaireHintsKey} from '../games/solitaire/settings';
const choices=[{value:'easy',label:'Easy'},{value:'medium',label:'Medium'},{value:'hard',label:'Hard'}];
type GameSettingsValue='slow'|'normal'|'fast'|'default';
const names:Record<string,string>={'tic-tac-toe':'arcade.tictactoe.difficulty.v1','ultimate-tic-tac-toe':'arcade:ultimate-ttt:level','snake':'arcade:snake:speed','sudoku':'arcade:sudoku:check','sum-logic':'arcade:sum-logic:auto','sum-logic-challenge':'arcade:sum-logic:challenge'};
const computerGames=new Set(['spades','tonk','dominoes','chess','checkers','backgammon','chinese-checkers','hearts','blackjack','uno','go-fish','gin-rummy','euchre','cribbage','battleship','mancala','farkle','reversi']);
const cardGames=new Set(['spades','tonk','hearts','solitaire','blackjack','uno','go-fish','gin-rummy','euchre','cribbage','spider-solitaire','freecell-solitaire']);
export type GameOverrides=Record<string,{speed?:GameSettingsValue,drag?:boolean}>;
function getOverrides():GameOverrides{try{const data=JSON.parse(readProfileSetting(overridesKey)||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{}}catch{return {}}}
function saved<T>(key:string,fallback:T):T{try{const raw=readProfileSetting(key);return raw===null?fallback:JSON.parse(raw) as T}catch{return fallback}}
function updateSaved(key:string,value:unknown){writeProfileSetting(key,value,undefined)}
export function GameSettings({games,activeSlug}:{games:Game[],activeSlug?:string}){
 const options=games.map(({slug,name})=>({value:slug,label:name})).sort((a,b)=>a.label.localeCompare(b.label));
 const [slug,setSlug]=useState(()=>activeSlug??options[0]?.value??'');
 useSyncExternalStore(subscribeProfile, () => JSON.stringify([...Object.values(names), overridesKey, earlySpadeLeadsKey, solitaireHintsKey].map(key => readProfileSetting(key))));
 const selected=games.find(g=>g.slug===slug);
 const current=getOverrides()[slug]||{};
 const setOverride=(patch:Partial<typeof current>)=>{const all=getOverrides();updateSaved(overridesKey,{...all,[slug]:{...current,...patch}})};
 const dropdown=(key:string,options:{value:string,label:string}[],fallback:string)=> <CustomSelect label={`${selected?.name} difficulty`} value={saved(key,fallback)} onChange={v=>updateSaved(key,v)} options={options}/>;
 const check=(key:string,label:string,fallback:boolean)=> <label><input type="checkbox" checked={saved(key,fallback)} onChange={e=>updateSaved(key,e.target.checked)}/> {label}</label>;
 return <fieldset className="game-settings-panel"><legend>Game-specific settings</legend><CustomSelect label="Game" value={slug} onChange={setSlug} options={options}/>
 {slug==='tic-tac-toe'&&dropdown(names[slug],choices,'medium')}
 {slug==='ultimate-tic-tac-toe'&&dropdown(names[slug],choices,'medium')}
 {slug==='snake'&&<CustomSelect label="Snake speed" value={saved(names[slug],'normal')} onChange={v=>updateSaved(names[slug],v)}
  options={[{value:'slow',label:'Slow'},{value:'normal',label:'Normal'},{value:'fast',label:'Fast'}]}/>}
 {slug==='sudoku'&&check(names[slug],'Show mistakes',true)}
 {slug==='sum-logic'&&<>{check(names[slug],'Automatically erase completed lines',false)}{check(names['sum-logic-challenge'],'Three-life challenge',false)}</>}
 {slug==='spades'&&check(earlySpadeLeadsKey,'Allow leading spades before they are broken',false)}
 {slug==='solitaire'&&check(solitaireHintsKey,'Enable hints in Solitaire',false)}
 {computerGames.has(slug)&&<CustomSelect label={selected?.name+' computer pacing'} value={current.speed||'default'}
  onChange={v=>setOverride({speed:v as GameSettingsValue})}
  options={[{value:'default',label:'Use general setting'},{value:'slow',label:'Slow'},{value:'normal',label:'Normal'},{value:'fast',label:'Fast'}]}/>}
 {cardGames.has(slug)&&<label><input type="checkbox" checked={current.drag!==false} onChange={e=>setOverride({drag:e.target.checked})}/> Enable dragging in {selected?.name}</label>}
 {!computerGames.has(slug)&&!cardGames.has(slug)&&!['tic-tac-toe','ultimate-tic-tac-toe','snake','sudoku','sum-logic'].includes(slug)&&<p>No additional game-specific options yet.</p>}
 <p className="settings-note">Some options apply on the next move or new round.</p>
 </fieldset>
}
