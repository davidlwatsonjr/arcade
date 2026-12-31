import {useEffect} from 'react';
import {isTypedPlay} from '../games/typedPlay';
import {writeProfileSetting} from '../cloud/profile';
import {checkpointMs,elapsedPlay,idleMs,playTimeKey} from './playTime';

/** One foreground, recently interacted-with game per browser. Counters are
 * monotonic per device and profile merge is idempotent across sync retries. */
export function usePlayTime(slug:string|undefined,account:string|null,enabled:boolean){
  useEffect(()=>{
    if(!slug||!enabled)return;
    const gameSlug=slug;
    const owner=crypto.randomUUID(), lease='arcade:play-time-owner:'+ (account??'guest');
    let last=performance.now(), lastInput=-Infinity, pending=0, wasActive=false, savedAt=last;
    function canCount(){
      if(document.documentElement.classList.contains("arcade-screensaver-open")||document.hidden||!document.hasFocus()||document.querySelector('dialog[open], [aria-modal=true], #game-menu[aria-expanded=true]'))return false;
      const game=document.querySelector('.game-content');
      if(!game||game.querySelector('.live-save[data-state=conflict]'))return false;
      const match=game.querySelector('[data-match-turn]');
      const board=match??game.querySelector('[data-solo-game]:not([hidden])');
      if(!board||board.querySelector('.round-finish, [data-reviewed], [data-play-paused=true]'))return false;
      if(match&&match.getAttribute('data-match-turn')!=='ready')return false;
      try{return localStorage.getItem(lease)===owner}catch{return false}
    }
    function flush(){
      const seconds=Math.floor(pending/1000);
      if(seconds<1)return;
      try{
        writeProfileSetting<Record<string,number>>(playTimeKey,old=>({...old,[gameSlug]:Math.min(Number.MAX_SAFE_INTEGER,(old[gameSlug]??0)+seconds)}),{},account);
        pending-=seconds*1000;
      }catch{}
    }
    function sample(force=false) {
      const now=performance.now();
      // Never include a suspended timer gap or an idle interval. Sample at
      // one second and checkpoint in batches rather than syncing every tick.
      if(now-last<=2500&&wasActive)pending+=elapsedPlay(last,now,true,lastInput);
      wasActive=now-lastInput<idleMs&&canCount();
      last=now;
      if(force||!wasActive||now-savedAt>=checkpointMs){flush();savedAt=now;}
    }
    function input(event:Event){
      if(!(event.target instanceof Element)||!isTypedPlay(gameSlug,event)&&!event.target.closest('.game-content [data-solo-game]:not([hidden]), .game-content .match-pilot'))return;
      if(event.target.closest('[aria-modal=true], dialog, #game-options'))return;
      sample();
      lastInput=performance.now();
      try{localStorage.setItem(lease,owner)}catch{return;}
      wasActive=canCount();
    }
    function stop(){sample(true);wasActive=false;}
    function visible(){if(document.hidden)stop();else {last=performance.now();wasActive=false;}}
    function storage(e:StorageEvent){if(e.key===lease&&e.newValue!==owner)stop();}
    const timer=window.setInterval(()=>sample(),1000);
    document.addEventListener('pointerdown',input,true);document.addEventListener('keydown',input,true);
    document.addEventListener('visibilitychange',visible);
    window.addEventListener('blur',stop);window.addEventListener('pagehide',stop);window.addEventListener('storage',storage);
    return ()=>{
      clearInterval(timer);stop();
      document.removeEventListener('pointerdown',input,true);document.removeEventListener('keydown',input,true);
      document.removeEventListener('visibilitychange',visible);
      window.removeEventListener('blur',stop);window.removeEventListener('pagehide',stop);window.removeEventListener('storage',storage);
      try{if(localStorage.getItem(lease)===owner)localStorage.removeItem(lease)}catch{}
    };
  },[slug,account,enabled]);
}
