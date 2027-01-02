/** Moves the focus back into the dialog when the focused control was disabled or removed.
 * Takes the first usable control, or the dialog heading. Focus the player moved elsewhere stays. */
export function keepFocus(...controls: (HTMLButtonElement | HTMLInputElement | null)[]) {
  const active = document.activeElement;
  if (active && active !== document.body && !active.matches(':disabled')) return;
  (controls.find(control => control?.isConnected && !control.disabled) ?? document.querySelector<HTMLElement>('#account-panel h2'))?.focus({ preventScroll: true });
}
