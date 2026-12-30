import { useCallback, useContext, useEffect, useRef } from 'react';
import { SaveBlocked } from '../cloud/local';
import { showBackDialog } from '../modal-history.js';
import './confirm.css';

const closeIcon = '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>';
let active: HTMLDialogElement | undefined;

// Themed replacement for window.confirm. The question ends at the first "?";
// anything after it is supporting detail. Only the action button resolves true.
// A second request while one is open is declined rather than queued.
export function confirmAction(message: string, action: string, signal?: AbortSignal): Promise<boolean> {
  if (active?.isConnected || signal?.aborted) return Promise.resolve(false);
  const [, question, detail] = /^([^?]*\??)\s*([\s\S]*)$/.exec(message)!;
  const opener = document.activeElement;
  const dialog = document.createElement('dialog');
  active = dialog;
  dialog.className = 'confirm-dialog';
  dialog.setAttribute('role', 'alertdialog');
  dialog.setAttribute('aria-labelledby', 'confirm-question');

  const button = (label: string, className: string, value: boolean) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = className;
    element.textContent = label;
    element.addEventListener('click', () => finish(value));
    return element;
  };
  const heading = document.createElement('h2');
  heading.id = 'confirm-question';
  heading.textContent = question;
  const close = button('', 'confirm-close', false);
  close.setAttribute('aria-label', 'Close confirmation');
  close.innerHTML = closeIcon;
  const header = document.createElement('div');
  header.className = 'confirm-heading';
  header.append(heading, close);
  dialog.append(header);
  if (detail) {
    const text = document.createElement('p');
    text.id = 'confirm-detail';
    text.textContent = detail;
    dialog.setAttribute('aria-describedby', text.id);
    dialog.append(text);
  }
  const cancel = button('Cancel', 'confirm-cancel', false);
  const footer = document.createElement('div');
  footer.className = 'confirm-actions';
  footer.append(cancel, button(action, 'confirm-accept', true));
  dialog.append(footer);

  let settle: (confirmed: boolean) => void;
  const answer = new Promise<boolean>(resolve => { settle = resolve; });
  const abort = () => finish(false);
  function finish(confirmed: boolean) {
    if (active !== dialog) return;
    active = undefined;
    signal?.removeEventListener('abort', abort);
    if (dialog.open) dialog.close();
    dialog.remove();
    if (opener instanceof HTMLElement && opener.isConnected) opener.focus({ preventScroll: true });
    // A menu action hides itself with the menu it closed.
    if (document.activeElement !== opener)
      document.getElementById('game-menu')?.focus({ preventScroll: true });
    settle(confirmed);
  }
  signal?.addEventListener('abort', abort);

  // Escape, Android Back and history Back all arrive as cancel.
  dialog.addEventListener('cancel', event => { event.preventDefault(); finish(false); });
  dialog.addEventListener('close', () => finish(false));
  // Keep an open game menu, board shortcuts and play tracking unaware of the
  // dialog, so cancelling returns the player to exactly where they were.
  for (const type of ['keydown', 'focusin', 'pointerdown', 'click'])
    dialog.addEventListener(type, event => event.stopPropagation());
  let pressedOutside = false;
  const outside = (event: MouseEvent) => {
    const rect = dialog.getBoundingClientRect();
    return event.target === dialog && (event.clientX < rect.left || event.clientX > rect.right ||
      event.clientY < rect.top || event.clientY > rect.bottom);
  };
  dialog.addEventListener('pointerdown', event => { pressedOutside = event.button === 0 && outside(event); });
  dialog.addEventListener('pointercancel', () => { pressedOutside = false; });
  dialog.addEventListener('click', event => {
    const dismiss = pressedOutside && outside(event);
    pressedOutside = false;
    if (dismiss) finish(false);
  });

  document.body.append(dialog);
  showBackDialog(dialog);
  cancel.focus({ preventScroll: true });
  return answer;
}

// Scoped to the calling component: leaving the game or match, or losing write
// access to its save, cancels the question so a late answer cannot change it.
export function useConfirm() {
  const blocked = useContext(SaveBlocked);
  const latestBlocked = useRef(blocked);
  latestBlocked.current = blocked;
  const scope = useRef<AbortController>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    scope.current = controller;
    return () => controller.abort();
  }, []);
  useEffect(() => {
    if (!blocked) return;
    scope.current?.abort();
    scope.current = new AbortController();
  }, [blocked]);
  return useCallback(async (message: string, action: string) => {
    const signal = scope.current?.signal;
    return await confirmAction(message, action, signal) && !signal?.aborted && !latestBlocked.current;
  }, []);
}
