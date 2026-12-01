import { useEffect, useRef, type KeyboardEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';

export function Modal({ id, title, closeLabel, onClose, children }: {
  id: string;
  title: string;
  closeLabel: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const headingId = id + '-heading';

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    heading.current?.focus();
    return () => { document.body.style.overflow = previous; };
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLElement>) {
    event.stopPropagation();
    if (event.defaultPrevented) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      onClose();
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
    <div className="settings-layer" onMouseDown={event => {
      if (event.target === event.currentTarget) onClose();
    }}>
      <section id={id} className="access-panel settings-dialog" role="dialog"
        aria-modal="true" aria-labelledby={headingId} onKeyDown={onKeyDown}>
        <div className="settings-dialog-header">
          <h2 id={headingId} ref={heading} tabIndex={-1}>{title}</h2>
          <button type="button" aria-label={closeLabel} onClick={onClose}>✕</button>
        </div>
        {children}
      </section>
    </div>,
    document.body,
  );
}
