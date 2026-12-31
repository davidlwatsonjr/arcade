import { useConfirm } from './confirm';
import { showBackDialog } from '../modal-history.js';
import { SaveBlocked } from '../cloud/local';
import { createContext, useContext } from 'react';
import { createPortal } from 'react-dom';

import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes } from 'react';
import './game-feedback.css';
import { useBackdropDismiss } from './dialog-dismiss';
export const SoloMenu = createContext<HTMLDivElement | null>(null);

export function SoloAction({children,...props}:ButtonHTMLAttributes<HTMLButtonElement>){
  const host=useContext(SoloMenu),blocked=useContext(SaveBlocked);
  return host?createPortal(<button type="button" {...props} disabled={blocked||props.disabled}>{children}</button>,host):null;
}

export function Thinking({ label = 'Thinking' }: { label?: string }) {
  return <span className="turn-pulse" role="status">{label}<i /><i /><i /></span>;
}

type ActionProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  result?: string | null | false;
  detail?: string;
  inProgress?: boolean;
  victory?: boolean;
};

// Keep the menu action available alongside the board and result dialog.
export function GameAction({ result, detail, victory, inProgress, ...button }: ActionProps) {
  const host = useContext(SoloMenu);
  const blocked = useContext(SaveBlocked);
  const ask = useConfirm();
  const latest = useRef(button);
  latest.current = button;
  const menu = host && createPortal(<button type="button" className={result ? undefined : "end-match"}
    disabled={blocked || button.disabled}
    onClick={async event => {
      if (!result && inProgress && !await ask(button.children + '? Current progress will be lost.', String(button.children))) return;
      if (!latest.current.disabled && latest.current.children === button.children) latest.current.onClick?.(event);
    }}>{button.children}</button>, host);
  return <>{menu}{result && (blocked
    ? <button {...button} className={`round-next ${button.className ?? ''}`} disabled />
    : <Finish title={result} detail={detail} victory={victory} button={button} />)}</>;
}

const dialogOpen = () => !!document.querySelector('dialog[open], [aria-modal="true"]');

function Finish({ title, detail, victory, button }: {
  title: string; detail?: string; victory?: boolean; button: ButtonHTMLAttributes<HTMLButtonElement>;
}) {
  const id = useId();
  const ref = useRef<HTMLDialogElement>(null);
  const [review, setReview] = useState(false);
  const [missed, setMissed] = useState(false);
  const [spoken, setSpoken] = useState(false);
  const reviewButton = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(false);
  function viewGame() {
    restoreFocus.current = true;
    setReview(true);
  }
  const backdrop = useBackdropDismiss(viewGame);
  useEffect(() => {
    if (review && restoreFocus.current) {
      const action = reviewButton.current;
      action?.focus({ preventScroll: true });
      action?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    }
  }, [review]);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    // Leave the last move visible briefly. A hidden solo board must never
    // interrupt an online match or an open settings dialog.
    const timer = window.setTimeout(() => {
      const covered = dialogOpen();
      if (dialog.closest('[hidden]') || covered) {
        setMissed(covered);
        setReview(true);
        return;
      }
      showBackDialog(dialog);
    }, 520);
    return () => {
      clearTimeout(timer);
      dialog.close();
    };
  }, []);

  // Nothing outside an open dialog is announced, so say a missed result once it closes.
  useEffect(() => {
    if (!missed || spoken) return;
    const timer = window.setInterval(() => {if (!dialogOpen()) setSpoken(true);}, 250);
    return () => clearInterval(timer);
  }, [missed, spoken]);

  if (review) return <>{missed && <span className="sr-only" role="status">{spoken && [title, detail].filter(Boolean).join(' ')}</span>}<button data-reviewed="" ref={reviewButton} {...button} className={`round-next ${button.className ?? ''}`} /></>;
  return <dialog ref={ref} className="round-finish" aria-labelledby={id}
    aria-describedby={detail ? id + '-detail' : undefined}
    onCancel={event => {event.preventDefault();viewGame();}} onKeyDown={e => e.stopPropagation()} {...backdrop}>
    <button type="button" className="finish-close" aria-label="Close result" onClick={viewGame}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>
    <div className="finish-emblem" aria-hidden="true">
      <svg viewBox="0 0 80 80" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
        {victory ? <path d="M22 14H58V30C58 60 22 60 22 30ZM22 20H9Q9 39 25 40M58 20H71Q71 39 55 40M40 53V65M27 67H53"/>
          : <path d="M40 9Q45 35 70 40Q45 45 40 71Q35 45 10 40Q35 35 40 9Z"/>}
      </svg>
    </div>
    <h2 id={id}>{title}</h2>
    {detail && <p id={id + '-detail'}>{detail}</p>}
    <button {...button} className="finish-next" onClick={event => {
      setReview(true);
      button.onClick?.(event);
    }} />
    <a href="/">Back to Lobby</a>
    <button type="button" className="finish-review" onClick={viewGame}>View game</button>
  </dialog>;
}
