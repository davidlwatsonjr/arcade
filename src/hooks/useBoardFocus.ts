import {useEffect,useRef,useState} from 'react';

/** Makes a board of buttons one tab stop. useBoardKeyboard moves between them with the arrow keys.
 * Squares count from the top left. Give `count` when squares can disappear, such as cards in a hand. */
export function useBoardFocus(start:number,count=Infinity){
  const [chosen,setActive]=useState(start);
  const active=Math.min(chosen,count-1);
  const [restarts,setRestarts]=useState(0);
  const [answered,setAnswered]=useState<{next:number}|null>(null);
  const board=useRef<HTMLDivElement>(null);
  const focus=(at:number)=>board.current?.querySelectorAll<HTMLElement>('button,[role=button]')[at]?.focus({preventScroll:true});

  // The replay button disappears when it is used; carry its focus to the board.
  useEffect(()=>{
    if(restarts&&(!document.activeElement||document.activeElement===document.body))focus(active);
  },[restarts]);

  // The board shows the answer by now, so a square that was used up has already taken its focus with it.
  useEffect(()=>{
    if(answered&&(!document.activeElement||document.activeElement===document.body))focus(answered.next);
  },[answered]);

  return {
    board,active,setActive,focus,
    square:(at:number)=>({tabIndex:active===at?0:-1,onFocus:()=>setActive(at)}),
    /** Call when a square is used up, with the selector of the controls that can do so. Its neighbor takes the focus. */
    leave(at:number,within:string){
      const next=Math.max(0,Math.min(at,count-2)),focused=!!document.activeElement?.closest(within);
      setActive(next);
      if(focused)requestAnimationFrame(()=>focus(next));
    },
    /** Call when the API has answered a move that uses up a square. Its neighbor takes the focus if the square is gone. */
    leaveAnswered(at:number){setAnswered({next:Math.max(0,Math.min(at,count-2))});},
    /** Call when a new game starts. */
    restart(at=start){setActive(at);setRestarts(n=>n+1);},
  };
}

/** For a match's board, which stays in place when a rematch opens and takes over the focus of the button that opened it. */
export function useMatchFocus(id:string,start:number){
  const focus=useBoardFocus(start),shown=useRef(id);
  useEffect(()=>{
    if(shown.current!==id)focus.restart();
    shown.current=id;
  },[id]);
  return focus;
}
