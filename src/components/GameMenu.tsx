import { useEffect, useRef, useState, type ReactNode } from 'react';
import './game-menu.css';

export function GameMenu({ children, host, soloHost, pending, learningAction }: {
  children: ReactNode;
  host: (element: HTMLDivElement | null) => void;
  soloHost: (element: HTMLDivElement | null) => void;
  pending: boolean;
  learningAction?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (event: Event) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    // Multiplayer actions render through a portal with a separate React ancestry.
    const menu = root.current!;
    const dismiss = () => { setOpen(false); trigger.current?.focus(); };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') dismiss();
    };
    const select = (event: MouseEvent) => {
      if ((event.target as Element).closest('#game-options button, #game-options a')) dismiss();
    };
    menu.addEventListener('keydown', escape);
    menu.addEventListener('click', select);
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    return () => {
      menu.removeEventListener('keydown', escape);
      menu.removeEventListener('click', select);
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
    };
  }, [open]);
  return <div className="game-tools">
    {children}
    <div ref={root} className="game-actions">
      <button type="button" id="game-menu" aria-label="Game menu" ref={trigger}
        aria-expanded={open} aria-controls="game-options" onClick={()=>setOpen(!open)}>•••</button>
      <div id="game-options" hidden={!open}>
        {pending && <span>Checking multiplayer…</span>}
        <div ref={host} />
        <a href="/">Back to Lobby</a>
        {learningAction}
        <div className="solo-options" ref={soloHost} />
      </div>
    </div>
  </div>;
}
