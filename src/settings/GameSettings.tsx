import {useEffect,useState} from 'react';
import type {Game} from '../lobby/organize';
const choices=[{value:'easy',label:'Easy'},{value:'medium',label:'Medium'},{value:'hard',label:'Hard'}];
type GameSettingsValue='slow'|'normal'|'fast'|'default';
const names:Record<string,string>={'tic-tac-toe':'arcade.tictactoe.difficulty.v1','ultimate-tic-tac-toe':'arcade:ultimate-ttt:level','snake':'arcade:snake:speed','sudoku':'arcade:sudoku:check','sum-logic':'arcade:sum-logic:auto','sum-logic-challenge':'arcade:sum-logic:challenge'};
const computerGames=new Set(['spades','tonk','dominoes','chess','checkers','backgammon','chinese-checkers','hearts','blackjack','uno','go-fish','gin-rummy','euchre','cribbage','battleship','mancala','farkle','reversi']);
const cardGames=new Set(['spades','tonk','hearts','solitaire','blackjack','uno','go-fish','gin-rummy','euchre','cribbage','spider-solitaire','freecell-solitaire']);
export type GameOverrides=Record<string,{speed?:GameSettingsValue,drag?:boolean}>;
const overridesKey='arcade:game-overrides:v1';
export function getOverrides():GameOverrides{try{const data=JSON.parse(localStorage.getItem(overridesKey)||'{}');return data&&typeof data==='object'&&!Array.isArray(data)?data:{}}catch{return {}}}
function saved<T>(key:string,fallback:T):T{try{const raw=localStorage.getItem(key);return raw===null?fallback:JSON.parse(raw) as T}catch{return fallback}}
function updateSaved(key:string,value:unknown){try{localStorage.setItem(key,JSON.stringify(value));window.dispatchEvent(new CustomEvent('arcade:setting-change',{detail:{key}}))}catch{}}
export function GameSettings({games,activeSlug}:{games:Game[],activeSlug?:string}){
 const [slug,setSlug]=useState(activeSlug||'tic-tac-toe');
 const [,refresh]=useState(0);
 useEffect(()=>{const update=()=>refresh(x=>x+1);window.addEventListener('arcade:setting-change',update);return()=>window.removeEventListener('arcade:setting-change',update)},[]);
 const selected=games.find(g=>g.slug===slug);
 const current=getOverrides()[slug]||{};
 const setOverride=(patch:Partial<typeof current>)=>{const all=getOverrides();updateSaved(overridesKey,{...all,[slug]:{...current,...patch}})};
 const dropdown=(key:string,options:{value:string,label:string}[],fallback:string)=> <select aria-label={selected?.name+' difficulty'} value={saved(key,fallback)} onChange={e=>updateSaved(key,e.target.value)}>{options.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select>;
 const check=(key:string,label:string,fallback:boolean)=> <label><input type="checkbox" checked={saved(key,fallback)} onChange={e=>updateSaved(key,e.target.checked)}/> {label}</label>;
 return <fieldset className="game-settings-panel"><legend>Game-specific settings</legend><label>Game<select value={slug} onChange={e=>setSlug(e.target.value)}>{games.slice().sort((a,b)=>a.name.localeCompare(b.name)).map(g=><option key={g.slug} value={g.slug}>{g.name}</option>)}</select></label>
 {slug==='tic-tac-toe'&&<label>Computer difficulty {dropdown(names[slug],choices,'medium')}</label>}
 {slug==='ultimate-tic-tac-toe'&&<label>Computer difficulty {dropdown(names[slug],choices,'medium')}</label>}
 {slug==='snake'&&<label>Snake speed {dropdown(names[slug],[{value:'slow',label:'Slow'},{value:'normal',label:'Normal'},{value:'fast',label:'Fast'}],'normal')}</label>}
 {slug==='sudoku'&&check(names[slug],'Show mistakes',true)}
 {slug==='sum-logic'&&<>{check(names[slug],'Automatically erase completed lines',false)}{check(names['sum-logic-challenge'],'Three-life challenge',false)}</>}
 {computerGames.has(slug)&&<label>Computer pacing<select aria-label={selected?.name+' computer pacing'} value={current.speed||'default'} onChange={e=>setOverride({speed:e.target.value as GameSettingsValue})}><option value="default">Use general setting</option><option value="slow">Slow</option><option value="normal">Normal</option><option value="fast">Fast</option></select></label>}
 {cardGames.has(slug)&&<label><input type="checkbox" checked={current.drag!==false} onChange={e=>setOverride({drag:e.target.checked})}/> Enable dragging in {selected?.name}</label>}
 {!computerGames.has(slug)&&!cardGames.has(slug)&&!['tic-tac-toe','ultimate-tic-tac-toe','snake','sudoku','sum-logic'].includes(slug)&&<p>No additional game-specific options yet.</p>}
 <p className="settings-note">Changes are saved on this device. Some options apply on the next move or new round.</p>
 </fieldset>
}
