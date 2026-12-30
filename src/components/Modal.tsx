import { useEffect, useLayoutEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal, flushSync } from 'react-dom';
import { registerModalBack, watchModalClose } from '../modal-history.js';

function lockPageScroll() {
  const root = document.documentElement;
  const body = document.body;
  const x = window.scrollX;
  const y = window.scrollY;
  const overflow = root.style.overflow;
  const previous = { position: body.style.position, top: body.style.top, width: body.style.width };

  root.style.overflow = 'hidden';
  Object.assign(body.style, { position: 'fixed', top: `-${y}px`, width: '100%' });

  return () => {
    Object.assign(body.style, previous);
    root.style.overflow = overflow;
    window.scrollTo({ left: x, top: y, behavior: 'instant' });
  };
}

export function Modal({ id, title, closeLabel, footerLabel, footerAction, dismissDisabled=false, onClose, children }: {
  id: string;
  title: string;
  closeLabel: string;
  footerLabel?: string;
  /** Primary next step, placed after a neutral dismiss button. */
  footerAction?: ReactNode;
  dismissDisabled?: boolean;
  onClose: () => void;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const backdropPress = useRef(false);
  const headingId = id + '-heading';
  const dismiss = useRef({ onClose, dismissDisabled });
  useLayoutEffect(() => { dismiss.current = { onClose, dismissDisabled }; }, [onClose, dismissDisabled]);
  useLayoutEffect(() => {
    const close = () => flushSync(() => { if (!dismiss.current.dismissDisabled) dismiss.current.onClose(); });
    const release = registerModalBack(close);
    const unwatch = watchModalClose(close, () => !dismiss.current.dismissDisabled);
    return () => { unwatch(); release(); };
  }, []);

  useEffect(() => {
    const unlock = lockPageScroll();
    heading.current?.focus({ preventScroll: true });
    return unlock;
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    event.stopPropagation();
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      if (!dismissDisabled) onClose();
      return;
    }
    if (event.key !== 'Tab') return;

    const controls = Array.from(event.currentTarget.querySelectorAll<HTMLElement>(
      'button, input, select, a[href], [tabindex]',
    )).filter(control => control.tabIndex >= 0 &&
      !control.matches(':disabled') && control.getClientRects().length > 0);
    const first = controls[0];
    const last = controls[controls.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || active === heading.current)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first?.focus();
    }
  }

  return createPortal(
    <div className="settings-layer"
      onPointerDown={event => { backdropPress.current = event.button === 0 && event.target === event.currentTarget; }}
      onPointerCancel={() => { backdropPress.current = false; }}
      onClick={event => {
        const closing = backdropPress.current && event.target === event.currentTarget;
        backdropPress.current = false;
        if (closing && !dismissDisabled) onClose();
      }}>
      <section id={id} className="access-panel settings-dialog" role="dialog"
        aria-modal="true" aria-labelledby={headingId} onKeyDown={onKeyDown}>
        <div className="settings-dialog-header">
          <h2 id={headingId} ref={heading} tabIndex={-1}>{title}</h2>
          <button type="button" className="settings-close-icon" aria-label={closeLabel} onClick={onClose} disabled={dismissDisabled}>
            <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>
          </button>
        </div>
        {children}
        {footerLabel && <div className="settings-dialog-footer"><button type="button" className={footerAction ? 'settings-dialog-secondary' : undefined} onClick={onClose} disabled={dismissDisabled}>{footerLabel}</button>{footerAction}</div>}
      </section>
    </div>,
    document.body,
  );
}
