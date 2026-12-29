export function createModalHistory(win: Window): {
  register(dismiss: () => void, isOpen?: () => boolean): () => void;
  replaceState(state: unknown, title: string, url?: string | URL | null, after?: () => void): void;
};
export function registerModalBack(dismiss: () => void, isOpen?: () => boolean): () => void;
export function replaceModalRoute(state: unknown, title: string, url?: string | URL | null, after?: () => void): void;
export function showBackDialog(dialog: HTMLDialogElement | null | undefined): void;
export function watchModalClose(dismiss: () => void, canDismiss: () => boolean): () => void;
