import {CustomSelect} from '../components/CustomSelect';
import {useEffect,useMemo,useState,type ReactNode} from 'react';
import {defaults,normalize,type Preferences} from './preferences';
import { accessibilityKey } from '../cloud/profile';
import { useProfileState } from '../hooks/useProfileState';

export function useAccessibility(account: string | null) {
 const [stored,setStored]=useProfileState<Partial<Preferences> | null>(accessibilityKey,null,account);
 const value=useMemo(() => normalize(stored,!account && localStorage.getItem('arcade:accessible-colors')==='true'),[stored,account]);
 const setValue=(next: Preferences) => {
  const changed=Object.entries(next).filter(([key, setting])=>setting!==value[key as keyof Preferences]);
  if(changed.length) setStored(current=>({...current,...Object.fromEntries(changed)}));
 };
 useEffect(()=>{const root=document.documentElement;root.classList.toggle('accessible-colors',value.palette==='friendly');root.classList.toggle('mono-colors',value.palette==='mono');root.classList.toggle('high-contrast',value.contrast);root.classList.toggle('large-text',value.largeText);root.classList.toggle('large-targets',value.largeTargets);root.classList.toggle('reduce-motion',value.motion==='reduced');root.classList.toggle('no-drag',!value.drag);root.classList.toggle('hide-timers',!value.timers);root.dataset.gameSpeed=value.speed;root.dataset.announcements=String(value.announcements);},[value]);
 return [value,setValue] as const}
import { Modal } from '../components/Modal';
type SettingsTab='appearance'|'gameplay';
export function AccessibilitySettings({value,onChange,onClose,notifications,pending=false}:{value:Preferences,onChange:(p:Preferences)=>void,onClose:()=>void,notifications?:ReactNode,pending?:boolean}){
 const [tab,setTab]=useState<SettingsTab>('appearance');
 function change<K extends keyof Preferences>(key:K,v:Preferences[K]){onChange({...value,[key]:v})}
 const tabs:[SettingsTab,string][]=[['appearance','Appearance'],['gameplay','Gameplay']];
 return <Modal id="access-panel" title="Settings" closeLabel="Close settings" onClose={onClose}>
  <div className="settings-tabs" role="tablist" aria-label="Settings categories">{tabs.map(([key,label])=><button id={'settings-tab-'+key} type="button" key={key} role="tab" aria-selected={tab===key} aria-controls="settings-tabpanel" tabIndex={tab===key?0:-1} onClick={()=>setTab(key)} onKeyDown={e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();const index=tabs.findIndex(([t])=>t===tab),next=e.key==='Home'?0:e.key==='End'?tabs.length-1:(index+(e.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length;setTab(tabs[next][0]);document.getElementById('settings-tab-'+tabs[next][0])?.focus()}}>{label}</button>)}</div>
  <div id="settings-tabpanel" role="tabpanel" aria-labelledby={'settings-tab-'+tab} className="settings-dialog-body" tabIndex={0}>
  {tab==='appearance'&&<><p>Choose how Arcade looks.</p><fieldset disabled={pending} aria-busy={pending||undefined}><legend>Appearance</legend>
  <CustomSelect label="Color palette" value={value.palette} onChange={next=>change('palette',next as Preferences['palette'])} options={[{value:'standard',label:'Standard'},{value:'friendly',label:'Color-vision friendly'},{value:'mono',label:'Monochrome'}]}/>
  <label><input type="checkbox" checked={value.contrast} onChange={e=>change('contrast',e.target.checked)}/> High contrast</label>
  <label><input type="checkbox" checked={value.largeText} onChange={e=>change('largeText',e.target.checked)}/> Larger text</label>
  <label><input type="checkbox" checked={value.largeTargets} onChange={e=>change('largeTargets',e.target.checked)}/> Larger controls</label>
  <label><input type="checkbox" checked={value.motion==='reduced'} onChange={e=>change('motion',e.target.checked?'reduced':'system')}/> Reduce motion (system preference always respected)</label>
  <label><input type="checkbox" checked={value.screensaver} onChange={e=>change('screensaver',e.target.checked)}/> Screensaver after 3 minutes (includes game reminders)</label>
  </fieldset><button type="button" disabled={pending} onClick={()=>onChange(defaults)}>Restore defaults</button></>}
  {tab==='gameplay'&&<><p>Preferences shared by all games.</p><fieldset disabled={pending} aria-busy={pending||undefined}><legend>Gameplay</legend>
  <label><input type="checkbox" checked={value.drag} onChange={e=>change('drag',e.target.checked)}/> Enable card dragging</label>
  <label><input type="checkbox" checked={value.announcements} onChange={e=>change('announcements',e.target.checked)}/> Additional game announcements</label>
  <label><input type="checkbox" checked={value.timers} onChange={e=>change('timers',e.target.checked)}/> Show running game timers</label>
  <CustomSelect label="Computer speed" value={value.speed} onChange={next=>change('speed',next as Preferences['speed'])} options={[{value:'slow',label:'Slow'},{value:'normal',label:'Normal'},{value:'fast',label:'Fast'}]}/>
  </fieldset>{notifications}</>}
  </div>
 </Modal>
}
