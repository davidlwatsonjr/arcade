import { overridesKey, readProfileSetting } from '../cloud/profile';
export type Preferences={palette:'standard'|'friendly'|'mono',contrast:boolean,largeText:boolean,largeTargets:boolean,motion:'system'|'reduced',screensaver:boolean,announcements:boolean,timers:boolean,speed:'slow'|'normal'|'fast'};
export const defaults:Preferences={palette:'standard',contrast:false,largeText:false,largeTargets:false,motion:'system',screensaver:true,announcements:true,timers:true,speed:'normal'};
export function normalize(value:unknown,legacy=false):Preferences{const p=(value&&typeof value==='object'?value:{}) as Partial<Preferences>;return {palette:p.palette==='friendly'||p.palette==='mono'||p.palette==='standard'?p.palette:legacy?'friendly':'standard',contrast:p.contrast===true,largeText:p.largeText===true,largeTargets:p.largeTargets===true,motion:p.motion==='reduced'?'reduced':'system',screensaver:p.screensaver!==false,announcements:p.announcements!==false,timers:p.timers!==false,speed:p.speed==='slow'||p.speed==='fast'?p.speed:'normal'}}
export function delay(base:number,speed:Preferences['speed']){return Math.round(base*(speed==='slow'?2.5:speed==='fast'?.5:1))}
// Preserve the reading time for completed tricks. Vary individual decisions
// before applying the player's global or game-specific speed setting.
export function computerDelay(base: number, kind: 'move' | 'trick' = 'move') {
  if (kind === 'move') base = Math.max(550, base + 170) + Math.random() * 580;
  if(typeof document==='undefined')return delay(base,'normal');let speed=document.documentElement.dataset.gameSpeed;try{const slug=document.documentElement.dataset.activeGame;const override=JSON.parse(readProfileSetting(overridesKey)||'{}')[slug||'']?.speed;if(['slow','normal','fast'].includes(override))speed=override}catch{}return delay(base,speed==='slow'?'slow':speed==='fast'?'fast':'normal')}
