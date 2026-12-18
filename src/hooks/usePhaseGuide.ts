import { useEffect, useRef } from 'react';

// Guide a discrete decision without moving the player during ordinary turns.
// Only a locally submitted decision can request the return to the board.
export function usePhaseGuide(ready:boolean, phaseActive:boolean, round:number){
  const area=useRef<HTMLDivElement>(null);
  const board=useRef<HTMLElement>(null);
  const submitted=useRef(false);
  useEffect(()=>{
    const returning=!phaseActive&&submitted.current;
    if(!ready&&!returning)return;
    let frame=0;
    let observer:MutationObserver|undefined;
    const blocked=()=>document.hidden||document.body.style.position==='fixed'||
      document.documentElement.classList.contains('arcade-screensaver-open')||
      !!document.querySelector('dialog[open], [aria-modal="true"], #game-menu[aria-expanded="true"]');
    const stop=()=>{observer?.disconnect();document.removeEventListener('visibilitychange',schedule)};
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
        const behavior=matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth';
        if(returning){
          submitted.current=false;
          if(document.activeElement===document.body)board.current?.focus({preventScroll:true});
          if(scrollY>0)window.scrollTo({top:0,behavior});
          return;
        }
        const rect=area.current?.getBoundingClientRect();
        const headerBottom=document.querySelector('.shell>header')?.getBoundingClientRect().bottom??0;
        if(rect&&(rect.bottom>innerHeight-4||rect.top<headerBottom))
          area.current?.scrollIntoView({block:'start',inline:'nearest',behavior});
      });
    }
    schedule();
    return()=>{cancelAnimationFrame(frame);stop()};
  },[ready,phaseActive,round]);
  return {area,board,submit:()=>{submitted.current=true},reset:()=>{submitted.current=false}};
}
