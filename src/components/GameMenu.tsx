import {GameGlyph} from './GameGlyph';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import './game-menu.css';

export function PendingMatchActions({offline=false,match=false}:{offline?:boolean;match?:boolean}){
  const reason=offline?'Offline — reconnect to use multiplayer':'Checking multiplayer…';
  return <div aria-busy={!offline||undefined} title={reason}>
    <button disabled>{match?'New match':'Play a friend'}</button>
    <button disabled>My matches</button>
    {match && <button disabled>Back to solo</button>}
    <p className="game-menu-status" role="status" title={reason}>{offline?"Offline":"Checking…"}</p>
  </div>;
}

export function GameMenu({ game, children, host, soloHost, pending, multiplayer, offline, inMatch, settings }: {
  game: { name: string; icon: string };
  children: ReactNode;
  host: (element: HTMLDivElement | null) => void;
  soloHost: (element: HTMLDivElement | null) => void;
  pending: boolean;
  multiplayer: boolean;
  offline: boolean;
  inMatch: boolean;
  settings?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) {
      root.current?.querySelectorAll('details[open]').forEach(el=>el.removeAttribute('open'));
      return;
    }
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const menu = root.current!;
    const focusOutside = (event: FocusEvent) => {
      // A label press can focus the enclosing tabindex=-1 game region before
      // native label activation forwards the click to its input. Keep the
      // menu mounted; real outside pointer presses and focusable peers close it.
      if (event.target instanceof Node && event.target.contains(menu)) return;
      outside(event);
    };
    const dismiss = () => { setOpen(false); trigger.current?.focus({preventScroll:true}); };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        const detail=(event.target as Element).closest('details[open]');
        if(detail){detail.removeAttribute('open');detail.querySelector('summary')?.focus();event.preventDefault();}
        else dismiss();
      }
    };
    const select = (event: MouseEvent) => {
      // Only actions dismiss. Checkboxes, choices and disclosures stay open.
      if ((event.target as Element).closest('#game-options button, #game-options a')) dismiss();
    };
    menu.addEventListener('keydown', escape);
    menu.addEventListener('click', select);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', focusOutside);
    return () => {
      menu.removeEventListener('keydown', escape);
      menu.removeEventListener('click', select);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', focusOutside);
    };
  }, [open]);
  return <div className="game-tools">
    <h1 className="game-title"><span className="game-title-icon" aria-hidden="true"><GameGlyph game={game}/></span><span>{game.name}</span></h1>
    {children}
    <div ref={root} className="game-actions">
      <button type="button" id="game-menu" aria-label="Game menu" ref={trigger}
        aria-expanded={open} aria-controls="game-options" onClick={()=>setOpen(!open)}>•••</button>
      <div id="game-options" hidden={!open}>
        {multiplayer && <section className="game-menu-group" aria-label="Multiplayer actions">
          <h2>Multiplayer</h2>
          {pending && <PendingMatchActions offline={offline} match={inMatch}/>}
          <div ref={host} />
        </section>}
        {!inMatch && settings}
        <section className="game-menu-group solo-group" aria-label="Game actions">
          <h2>Game actions</h2>
          <div className="solo-options" ref={soloHost} />
        </section>
      </div>
    </div>
  </div>;
}
