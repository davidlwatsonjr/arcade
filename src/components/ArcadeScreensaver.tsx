import { useEffect, useRef } from 'react';
import './screensaver.css';
import {matchNotificationUrl, notificationWake} from '../multiplayer/pushNotification';

const idleDelay = 3 * 60 * 1000;
const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'click'] as const;

export function reminderTimes(game: string | undefined, random = Math.random) {
  const deliberate = ['chess','checkers','sudoku','sum-logic','ultimate-tic-tac-toe','reversi'].includes(game ?? '');
  return deliberate
    ? [105_000 + random()*15000, 160_000 + random()*10000]
    : [75_000 + random()*15000, 145_000 + random()*10000];
}
const duration = 4_500;

function promptFor(game?: string) {
  if (!game || game === 'snake' || document.hidden ||
      document.querySelector('dialog[open], [aria-modal="true"], input:focus, textarea:focus, [role="listbox"]')) return;
  const board = document.querySelector('.game-content');
  if (!board || board.querySelector('#game-menu[aria-expanded=true], [data-state=conflict], [data-resolving=true]')) return;
  const match = board.querySelector<HTMLElement>('[data-match-turn]');
  if (match) {
    if (match.dataset.matchTurn !== 'ready') return;
  } else if (board.querySelector('.turn-pulse, .round-finish, [data-reviewed], [data-solo-game][hidden]')) return;
  const rect = board.getBoundingClientRect();
  if (rect.bottom < 80 || rect.top > innerHeight) return;
  return ['sudoku','sum-logic','wordle','hangman','solitaire','freecell-solitaire','spider-solitaire'].includes(game)
    ? 'Ready to keep playing?' : 'Your move';
}

export function ArcadeScreensaver({ game }: { game?: string }) {
  const promptRef = useRef<HTMLDivElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const element = dialogRef.current;
    if (!element?.showModal) return;
    const dialog = element;

    const root = document.documentElement;
    let lastActivity = Date.now();
    let lastPlay = lastActivity;
    let reminders = reminderTimes(game);
    let timer: number;
    let reminderIndex = 0;
    let turnSince = lastActivity;
    const prompt = promptRef.current!;
    const match = document.querySelector('.game-content');
    const observer = new MutationObserver(() => {
      turnSince = Date.now();
      prompt.hidden = true;
    });
    if (match) observer.observe(match, { attributes: true, subtree: true, attributeFilter: ['data-match-turn'] });

    function reset(played = true) {
      lastActivity = Date.now();
      if (played) {
        lastPlay = lastActivity;
        reminderIndex = 0;
        reminders = reminderTimes(game);
        checkIdle();
      }
      prompt.hidden = true;
    }
    let suppressClick = false;

    function checkIdle() {
      window.clearTimeout(timer);
      if (dialog.open || document.hidden) return;

      const elapsed = Date.now() - lastActivity;
      prompt.hidden = true;
      if (elapsed < idleDelay) {
        let next = idleDelay - elapsed;
        const thinking = Date.now() - lastPlay;
        while (game && reminderIndex < reminders.length) {
          const at = reminders[reminderIndex];
          if (thinking < at) {
            next = Math.min(next, Math.ceil(at - thinking));
            break;
          }
          if (elapsed < 10000 && thinking < at + 15000) {
            next = Math.min(next, 10000 - elapsed);
            break;
          }
          reminderIndex++;
          // Skip missed prompts after a suspended tab or a recent turn change.
          if (elapsed < 10000 || thinking >= at + 15000 || Date.now() - turnSince < 60_000) continue;
          const message = promptFor(game);
          if (message) {
            prompt.textContent = message;
            prompt.hidden = false;
            next = Math.min(next, duration);
            break;
          }
        }
        timer = window.setTimeout(checkIdle, next);
        return;
      }

      dialog.showModal();
      root.classList.add('arcade-screensaver-open');
    }

    function dismiss() {
      if(dialog.open)dialog.close();
      root.classList.remove('arcade-screensaver-open');
      reset();
    }

    // Returning from the OS launcher/app switcher is itself user activity.
    // Never synthesize a board click or dismiss another modal.
    function wake() {
      if(document.hidden)return;
      suppressClick=false;
      dismiss();
    }
    function visibilityChanged(){
      if(document.hidden){window.clearTimeout(timer);prompt.hidden=true;}
      else wake();
    }
    function pageShown(event:PageTransitionEvent){
      if(event.persisted)wake();
      else checkIdle();
    }
    function focusReturned(){
      if(matchMedia('(display-mode: standalone)').matches&&matchMedia('(pointer: coarse)').matches)wake();
    }
    function message(event:MessageEvent){
      if(event.data?.type!==notificationWake)return;
      const route=matchNotificationUrl(event.data.url,location.origin);
      if(route?.href===location.href)wake();
    }

    function handleActivity(event: Event) {
      if (!event.isTrusted) return;

      // A tap that wakes the screen must not activate a control underneath it.
      if (event.type === 'pointerdown' || event.type === 'keydown') suppressClick = false;
      if (event.type === 'click' && suppressClick) {
        suppressClick = false;
        event.preventDefault();
        event.stopImmediatePropagation();
        return;
      }

      if (dialog.open) {
        suppressClick = event.type === 'pointerdown';
        if (event.cancelable) event.preventDefault();
        event.stopImmediatePropagation();
        dismiss();
      } else {
        const target = event.target instanceof Element ? event.target : null;
        const onBoard = target?.closest('[data-solo-game], .match-pilot');
        const key = event instanceof KeyboardEvent ? event.key : '';
        const played = Boolean(onBoard && (event.type === 'pointerdown' || event.type === 'click' ||
          (key && !['Tab','Shift','Escape','Alt','Control','Meta'].includes(key)))) ||
          (game === 'wordle' && /^(?:[a-z]|Backspace|Enter)$/i.test(key) && !target?.closest('[role=dialog]'));
        reset(played);
      }
    }

    function handleCancel(event: Event) {
      event.preventDefault();
      dismiss();
    }

    checkIdle();
    for (const type of activityEvents) {
      window.addEventListener(type, handleActivity, { capture: true, passive: false });
    }
    dialog.addEventListener('cancel', handleCancel);
    window.addEventListener('pageshow', pageShown);
    document.addEventListener('visibilitychange', visibilityChanged);
    window.addEventListener('focus', focusReturned);
    navigator.serviceWorker?.addEventListener('message',message);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      if (dialog.open) dialog.close();
      root.classList.remove('arcade-screensaver-open');
      for (const type of activityEvents) window.removeEventListener(type, handleActivity, true);
      dialog.removeEventListener('cancel', handleCancel);
      window.removeEventListener('pageshow', pageShown);
      document.removeEventListener('visibilitychange', visibilityChanged);
      window.removeEventListener('focus', focusReturned);
      navigator.serviceWorker?.removeEventListener('message',message);
    };
  }, [game]);

  return <>
    <div hidden ref={promptRef} className="move-reminder" role="status" />
    <dialog ref={dialogRef} className="arcade-screensaver" aria-label="Arcade screensaver">
      <div className="screensaver-lane" aria-hidden="true">
        <div className="screensaver-bounce">
          <img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" />
        </div>
      </div>
    </dialog>
  </>;
}
