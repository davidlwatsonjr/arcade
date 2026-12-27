import {useRef} from 'react';
import './game-search.css';

export function GameSearch({id,query,onChange,placeholder}:{id:string;query:string;onChange:(query:string)=>void;placeholder:string}) {
  const input=useRef<HTMLInputElement>(null);
  return <div className="game-search-field">
    <input ref={input} id={id} type="search" placeholder={placeholder} value={query} onChange={event=>onChange(event.target.value)}/>
    {query&&<button type="button" className="game-search-clear" aria-label="Clear search" title="Clear search" onClick={()=>{input.current?.focus();onChange('')}}>
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18"/></svg>
    </button>}
  </div>;
}
