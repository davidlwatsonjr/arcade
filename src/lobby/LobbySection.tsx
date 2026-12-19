import type {ReactNode} from 'react';
import {DisclosureChevron} from '../components/DisclosureChevron';
import {NavigationIcon} from '../components/ArcadeNavigation';

export function LobbySection({title,id,icon,count,open,onToggle,disabled,reason,summary,summaryLabel,children,contentId}:{
 title:string;id:string;icon:string;count?:number;open:boolean;onToggle:()=>void;disabled?:boolean;reason?:string;
 summary?:ReactNode;summaryLabel?:string;children:ReactNode;contentId?:string;
}){
 const bodyId=contentId??id+'-content';
 return <section id={id} className="lobby-group lobby-disclosable" aria-label={title}>
   <h2 className="lobby-group-title">
     <button className="lobby-disclosure" type="button" aria-expanded={open} aria-controls={bodyId}
       aria-description={reason??([count!==undefined?count+(count===1?' item':' items'):undefined,summaryLabel].filter(Boolean).join(', ')||undefined)} disabled={disabled} title={reason} onClick={onToggle}>
       <span className="lobby-section-icon"><NavigationIcon name={icon}/></span>
       <span className="lobby-section-name">{title}</span>
       {summary}
       <span className="lobby-section-count" aria-hidden="true">{count??'—'}</span>
       <DisclosureChevron/>
     </button>
   </h2>
   <div id={bodyId} className="lobby-section-content" hidden={!open}>{children}</div>
 </section>;
}
