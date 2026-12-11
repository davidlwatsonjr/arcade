import { useEffect, useRef } from 'react';
import './screensaver.css';

const idleDelay = 3 * 60 * 1000;
const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'wheel', 'scroll', 'click'] as const;

export function LobbyScreensaver() {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const idleFocusRef = useRef<HTMLDivElement>(null);
  const dismissRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const element = dialogRef.current;
    if (!element?.showModal) return;
    const dialog = element;

    const root = document.documentElement;
    let lastActivity = Date.now();
    let timer: number;
    let suppressClick = false;

    function checkIdle() {
      window.clearTimeout(timer);
      if (dialog.open) return;

      const remaining = idleDelay - (Date.now() - lastActivity);
      if (remaining > 0) {
        timer = window.setTimeout(checkIdle, remaining);
        return;
      }

      dialog.showModal();
      idleFocusRef.current?.focus({ preventScroll: true });
      root.classList.add('lobby-screensaver-open');
    }

    function dismiss() {
      dialog.close();
      root.classList.remove('lobby-screensaver-open');
      lastActivity = Date.now();
      checkIdle();
    }

    function handleActivity(event: Event) {
      const dismissClick = event.type === 'click' && event.target === dismissRef.current;
      if (!event.isTrusted && !dismissClick) return;
      // Let keyboard users reach the dismiss control without waking the lobby.
      if (dialog.open && event instanceof KeyboardEvent && event.key === 'Tab') return;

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
        lastActivity = Date.now();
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
      if (dialog.open) dialog.close();
      root.classList.remove('lobby-screensaver-open');
      for (const type of activityEvents) window.removeEventListener(type, handleActivity, true);
      dialog.removeEventListener('cancel', handleCancel);
      window.removeEventListener('pageshow', checkIdle);
      document.removeEventListener('visibilitychange', checkIdle);
    };
  }, []);

  return (
    <dialog ref={dialogRef} className="lobby-screensaver" aria-label="Arcade screensaver">
      <div ref={idleFocusRef} className="screensaver-lane" tabIndex={-1}>
        <div className="screensaver-bounce" aria-hidden="true">
          <img src={import.meta.env.BASE_URL + 'icon.svg'} alt="" />
        </div>
      </div>
      <button ref={dismissRef} type="button">Return to Arcade</button>
    </dialog>
  );
}
