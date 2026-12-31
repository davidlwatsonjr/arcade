import {useEffect,useRef,useState} from 'react';

/** Makes a board of buttons one tab stop. useBoardKeyboard moves between them with the arrow keys.
 * Squares count from the top left. Give `count` when squares can disappear, such as cards in a hand. */
export function useBoardFocus(start:number,count=Infinity){
  const [chosen,setActive]=useState(start);
  const active=Math.min(chosen,count-1);
  const [restarts,setRestarts]=useState(0);
  const board=useRef<HTMLDivElement>(null);
  const focus=(at:number)=>board.current?.querySelectorAll<HTMLElement>('button')[at]?.focus({preventScroll:true});

  // The replay button disappears when it is used; carry its focus to the board.
  useEffect(()=>{
    if(restarts&&(!document.activeElement||document.activeElement===document.body))focus(active);
  },[restarts]);

  return {
    board,setActive,focus,
    square:(at:number)=>({tabIndex:active===at?0:-1,onFocus:()=>setActive(at)}),
    /** Call when a new game starts. */
    restart(at=start){setActive(at);setRestarts(n=>n+1);},
  };
}
