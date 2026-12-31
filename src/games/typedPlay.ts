const typed: Readonly<Record<string, RegExp>> = {
  hangman: /^[a-z]$/i,
  wordle: /^(?:[a-z]|Backspace|Enter)$/i,
};

/** Some games take typed letters wherever the focus is. Such a key counts as play, like a press on the board. */
export function isTypedPlay(game: string | undefined, event: Event) {
  if (!game || !(event instanceof KeyboardEvent) || event.ctrlKey || event.metaKey || event.altKey) return false;
  return !!typed[game]?.test(event.key ?? '')
    && !(event.target instanceof Element && event.target.closest('input, textarea, select, dialog, [role=dialog], #game-options'));
}
