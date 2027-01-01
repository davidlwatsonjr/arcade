import { useEffect, useRef } from 'react';
import type { PointerEvent as ReactPointerEvent, MouseEvent } from 'react';
type Active<T> = { value:T; pointer:number; x:number; y:number; left:number; top:number; source:HTMLElement; ghost:HTMLElement|null; target:HTMLElement|null };
/** `onLift` runs as a drag begins, before the copy under the pointer is made. Finish its rendering there (flushSync). */
export function useCardDrag<T>(onDrop:(value:T,target:string)=>void,onLift?:(value:T)=>void) {
  const active=useRef<Active<T>|null>(null);
  const suppress=useRef(0);
  const handler=useRef(onDrop);
  handler.current=onDrop;
  function clear() {
    const a=active.current;
    if(!a)return;
    active.current=null;
    a.ghost?.remove();
    a.source.classList.remove('card-dragging');
    a.target?.classList.remove('card-drop-hover');
    document.body.classList.remove('card-drag-active');
    if(a.source.hasPointerCapture(a.pointer))a.source.releasePointerCapture(a.pointer);
  }
  useEffect(()=>()=>clear(),[]);
  // A source that can no longer be dragged, or is gone, stops receiving the events that would end its drag.
  useEffect(()=>{
    const source=active.current?.source;
    if(source&&!(source.isConnected&&source.dataset.cardDrag))clear();
  });
  function source(value:T,enabled=true) {
    if(!enabled)return {};
    return {
      'data-card-drag':'true',
      draggable:false,
      onPointerDown:(e:ReactPointerEvent<HTMLElement>)=>{
        if(!e.isPrimary||e.button!==0||active.current||(e.target as HTMLElement).closest('button')!==e.currentTarget&&(e.target as HTMLElement).closest('button')!==null)return;
        active.current={value,pointer:e.pointerId,x:e.clientX,y:e.clientY,left:0,top:0,source:e.currentTarget,ghost:null,target:null};
        e.currentTarget.setPointerCapture(e.pointerId);
      },
      onPointerMove:(e:ReactPointerEvent<HTMLElement>)=>{
        const a=active.current;if(!a||a.pointer!==e.pointerId)return;
        if(!a.ghost&&Math.hypot(e.clientX-a.x,e.clientY-a.y)<7)return;
        if(!a.ghost){
          onLift?.(a.value);
          const rect=a.source.getBoundingClientRect();
          const ghost=a.source.cloneNode(true) as HTMLElement;
          ghost.removeAttribute('id');ghost.querySelectorAll('[id]').forEach(n=>n.removeAttribute('id'));
          ghost.setAttribute('aria-hidden','true');ghost.setAttribute('inert','');
          ghost.classList.add('card-drag-ghost');
          Object.assign(ghost.style,{width:rect.width+'px',height:rect.height+'px',left:'0',top:'0',transform:'none'});
          // Beside its source, so styles that depend on the game around it still apply.
          (a.source.parentElement??document.body).appendChild(ghost);a.ghost=ghost;
          // A container around the source can move the origin of fixed positions, depending on the browser.
          const origin=ghost.getBoundingClientRect();a.left=origin.left;a.top=origin.top;
          a.source.classList.add('card-dragging');document.body.classList.add('card-drag-active');
        }
        e.preventDefault();
        a.ghost.style.transform='translate3d('+(e.clientX-a.left-a.ghost.offsetWidth/2)+'px,'+(e.clientY-a.top-a.ghost.offsetHeight/2)+'px,0)';
        const target=document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-card-drop]')??null;
        if(target!==a.target){a.target?.classList.remove('card-drop-hover');target?.classList.add('card-drop-hover');a.target=target}
      },
      onPointerUp:(e:ReactPointerEvent<HTMLElement>)=>{
        const a=active.current;if(!a||a.pointer!==e.pointerId)return;
        const moved=!!a.ghost;
        const target=moved?document.elementFromPoint(e.clientX,e.clientY)?.closest<HTMLElement>('[data-card-drop]'):null;
        const value=a.value;
        clear();
        if(moved){suppress.current=performance.now()+350;e.preventDefault();if(target?.dataset.cardDrop)handler.current(value,target.dataset.cardDrop)}
      },
      onPointerCancel:()=>clear(),
      onLostPointerCapture:()=>clear(),
      onClickCapture:(e:MouseEvent<HTMLElement>)=>{if(e.detail!==0&&performance.now()<suppress.current){e.preventDefault();e.stopPropagation();suppress.current=0}},
    };
  }
  const target=(id:string,enabled=true)=>enabled?{'data-card-drop':id}:{};
  return {source,target};
}
