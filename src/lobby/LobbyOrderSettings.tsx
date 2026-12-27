import {useLayoutEffect,useRef} from 'react';
import {defaultSectionOrder,sectionTitles,type SectionId} from './sectionOrder';

export function LobbyOrderSettings({order,onMove,onReset,pending}:{order:readonly SectionId[];onMove:(id:SectionId,direction:-1|1)=>void;onReset:()=>void;pending:boolean}){
 const restoreFocus=useRef<HTMLButtonElement|null>(null);
 useLayoutEffect(()=>{
   restoreFocus.current?.focus();
   restoreFocus.current=null;
 },[order]);
 const isDefault=order.every((id,index)=>id===defaultSectionOrder[index]);
 return <section aria-labelledby="lobby-order-title" aria-busy={pending||undefined} className="lobby-order-settings">
   <h3 id="lobby-order-title">Customize Lobby</h3>
   <p>Choose the section order for the lobby and navigation.</p>
   <ol className="lobby-order-list" aria-label="Lobby section order" role="list">
     {order.map((id,index)=><li key={id}>
       <span>{sectionTitles[id]}</span>
       <div className="lobby-order-actions">
         {([-1,1] as const).map(direction=>{
           const unavailable=index+direction<0||index+direction>=order.length;
           const label='Move '+sectionTitles[id]+(direction===-1?' up':' down');
           return <button type="button" key={direction} aria-label={label} title={label} disabled={pending} aria-disabled={unavailable}
             onClick={event=>{if(unavailable||pending)return;restoreFocus.current=event.currentTarget;onMove(id,direction)}}>
               <span aria-hidden="true">{direction===-1?'↑':'↓'}</span>
             </button>;
         })}
       </div>
     </li>)}
     <li><span>All Games</span><small>Always last</small></li>
   </ol>
   <button type="button" className="lobby-order-reset" disabled={pending} aria-disabled={isDefault} onClick={()=>{if(!isDefault&&!pending)onReset()}}>Reset to Default</button>
   <span className="sr-only" role="status">Lobby order: {order.map(id=>sectionTitles[id]).join(', ')}, All Games.</span>
 </section>
}
