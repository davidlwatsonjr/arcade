import {CustomSelect} from '../components/CustomSelect';
import {useEffect,useState,useRef,type ReactNode,type KeyboardEvent} from 'react';
import {defaults,normalize,type Preferences} from './preferences';
const key='arcade:accessibility:v2';
export function useAccessibility(){const [value,setValue]=useState<Preferences>(()=>{try{return normalize(JSON.parse(localStorage.getItem(key)||'null'),localStorage.getItem('arcade:accessible-colors')==='true')}catch{return defaults}});
 useEffect(()=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}const root=document.documentElement;root.classList.toggle('accessible-colors',value.palette==='friendly');root.classList.toggle('mono-colors',value.palette==='mono');root.classList.toggle('high-contrast',value.contrast);root.classList.toggle('large-text',value.largeText);root.classList.toggle('large-targets',value.largeTargets);root.classList.toggle('reduce-motion',value.motion==='reduced');root.classList.toggle('no-drag',!value.drag);root.classList.toggle('hide-timers',!value.timers);root.dataset.gameSpeed=value.speed;root.dataset.announcements=String(value.announcements);},[value]);
 return [value,setValue] as const}
import {createPortal} from 'react-dom';
type SettingsTab='appearance'|'gameplay'|'games';
export function AccessibilitySettings({value,onChange,onClose,children}:{value:Preferences,onChange:(p:Preferences)=>void,onClose:()=>void,children?:ReactNode}){
 const heading=useRef<HTMLHeadingElement>(null);
 const [tab,setTab]=useState<SettingsTab>('appearance');
 useEffect(()=>{const previous=document.body.style.overflow;document.body.style.overflow='hidden';heading.current?.focus();return()=>{document.body.style.overflow=previous}},[]);
 function change<K extends keyof Preferences>(key:K,v:Preferences[K]){onChange({...value,[key]:v})}
 const tabs:[SettingsTab,string][]=[['appearance','Appearance'],['gameplay','Gameplay'],['games','Game Settings']];
 function onKey(e:KeyboardEvent<HTMLElement>){if(e.key==='Escape'){e.stopPropagation();e.preventDefault();onClose();return}
 if(e.key==='Tab'){const panel=e.currentTarget;const nodes=Array.from(panel.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),a[href],[tabindex]:not([tabindex="-1"])')).filter(el=>el.getClientRects().length>0);
 if(!nodes.length)return;const first=nodes[0],last=nodes[nodes.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus()}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus()}}
 }
 return createPortal(<div className="settings-layer" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}>
 <section id="access-panel" className="access-panel settings-dialog" role="dialog" aria-modal="true" aria-labelledby="access-heading" onKeyDown={onKey}>
  <div className="settings-dialog-header"><h2 id="access-heading" tabIndex={-1} ref={heading}>Settings</h2><button type="button" onClick={onClose} aria-label="Close settings">✕</button></div>
  <div className="settings-tabs" role="tablist" aria-label="Settings categories">{tabs.map(([key,label])=><button id={'settings-tab-'+key} type="button" key={key} role="tab" aria-selected={tab===key} aria-controls="settings-tabpanel" tabIndex={tab===key?0:-1} onClick={()=>setTab(key)} onKeyDown={e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const index=tabs.findIndex(([t])=>t===tab),next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;setTab(tabs[next][0]);document.getElementById('settings-tab-'+tabs[next][0])?.focus()}}>{label}</button>)}</div>
  <div id="settings-tabpanel" role="tabpanel" aria-labelledby={'settings-tab-'+tab} className="settings-dialog-body" tabIndex={0}>
  {tab==='appearance'&&<><p>Choose how Arcade looks on this device.</p><fieldset><legend>Appearance</legend>
  <CustomSelect label="Color palette" value={value.palette} onChange={next=>change('palette',next as Preferences['palette'])} options={[{value:'standard',label:'Standard'},{value:'friendly',label:'Color-vision friendly'},{value:'mono',label:'Monochrome'}]}/>
  <label><input type="checkbox" checked={value.contrast} onChange={e=>change('contrast',e.target.checked)}/> High contrast</label>
  <label><input type="checkbox" checked={value.largeText} onChange={e=>change('largeText',e.target.checked)}/> Larger text</label>
  <label><input type="checkbox" checked={value.largeTargets} onChange={e=>change('largeTargets',e.target.checked)}/> Larger controls</label>
  <label><input type="checkbox" checked={value.motion==='reduced'} onChange={e=>change('motion',e.target.checked?'reduced':'system')}/> Reduce motion (system preference always respected)</label>
  </fieldset><button type="button" onClick={()=>onChange(defaults)}>Restore defaults</button></>}
  {tab==='gameplay'&&<><p>Preferences shared by all games.</p><fieldset><legend>Gameplay</legend>
  <label><input type="checkbox" checked={value.drag} onChange={e=>change('drag',e.target.checked)}/> Enable card dragging</label>
  <label><input type="checkbox" checked={value.announcements} onChange={e=>change('announcements',e.target.checked)}/> Additional game announcements</label>
  <label><input type="checkbox" checked={value.timers} onChange={e=>change('timers',e.target.checked)}/> Show running game timers</label>
  <CustomSelect label="Computer speed" value={value.speed} onChange={next=>change('speed',next as Preferences['speed'])} options={[{value:'slow',label:'Slow'},{value:'normal',label:'Normal'},{value:'fast',label:'Fast'}]}/>
  </fieldset></>}
  {tab==='games'&&children}
  </div>
 </section></div>,document.body)
}
