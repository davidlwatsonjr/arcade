import { useEffect, useRef } from 'react';
import './screensaver.css';

const idleDelay = 3 * 60 * 1000;
const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'click'] as const;

const reminders = [75_000, 145_000];
const duration = 4_500;

function promptFor(game?: string) {
  if (!game || game === 'snake' || document.hidden ||
      document.querySelector('dialog[open], [aria-modal="true"], input:focus, textarea:focus, [role="listbox"]')) return;
  const board = document.querySelector('.game-content');
  if (!board) return;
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

    function reset() {
      lastActivity = Date.now();
      reminderIndex = 0;
      prompt.hidden = true;
    }
    let suppressClick = false;

    function checkIdle() {
      window.clearTimeout(timer);
      if (dialog.open) return;

      const elapsed = Date.now() - lastActivity;
      prompt.hidden = true;
      if (elapsed < idleDelay) {
        let next = idleDelay;
        while (game && reminderIndex < reminders.length) {
          const at = reminders[reminderIndex];
          if (elapsed < at) {
            next = at;
            break;
          }
          reminderIndex++;
          // Skip missed prompts after a suspended tab or a recent turn change.
          if (elapsed >= at + duration || Date.now() - turnSince < 60_000) continue;
          const message = promptFor(game);
          if (message) {
            prompt.textContent = message;
            prompt.hidden = false;
            next = at + duration;
            break;
          }
        }
        timer = window.setTimeout(checkIdle, next - elapsed);
        return;
      }

      dialog.showModal();
      root.classList.add('arcade-screensaver-open');
    }

    function dismiss() {
      dialog.close();
      root.classList.remove('arcade-screensaver-open');
      reset();
      checkIdle();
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
        // The pending check will recalculate the remaining delay.
        reset();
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
    window.addEventListener('pageshow', checkIdle);
    document.addEventListener('visibilitychange', checkIdle);

    return () => {
      window.clearTimeout(timer);
      observer.disconnect();
      if (dialog.open) dialog.close();
      root.classList.remove('arcade-screensaver-open');
      for (const type of activityEvents) window.removeEventListener(type, handleActivity, true);
      dialog.removeEventListener('cancel', handleCancel);
      window.removeEventListener('pageshow', checkIdle);
      document.removeEventListener('visibilitychange', checkIdle);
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
