import {lazy, Suspense, useEffect, useRef, type ComponentType, type ReactNode} from 'react';
import type {Match} from './client';
import type {later} from './games';
import {matchStatus, needsMove} from './matchPresentation';

/** What every later game's board gets. The board shows the status and places the result action. */
export type MatchBoardProps<View, Action> = {
  /** The match ID, for what a board keeps on this device. */
  id: string;
  /** What this seat may see: the result of view() in the game's server entry. */
  view: View;
  seat: number;
  names: readonly string[];
  /** False while offline, while sending, and whenever this seat cannot act. */
  canAct: boolean;
  /** True once the match has ended, also by a cancelled invitation. */
  over: boolean;
  /** Ends when the action was accepted, and the view has changed, or when it was not. */
  submit: (action: Action) => Promise<void>;
  status: string;
  /** The result and Rematch, once the match has ended. The reason, if given, is shown with the result. */
  next: (reason?: string) => ReactNode;
};
// Each game has its own view and action types; only its board and server entry know them.
type Board = ComponentType<MatchBoardProps<any, any>>;

/** One line for each later game. */
const boards: Record<keyof typeof later, Board> = {
  'ultimate-tic-tac-toe': lazy(() => import('../games/ultimate-tic-tac-toe/MatchBoard')),
  checkers: lazy(() => import('../games/checkers/MatchBoard')),
  chess: lazy(() => import('../games/chess/MatchBoard')),
  battleship: lazy(() => import('../games/battleship/MatchBoard')),
  cribbage: lazy(() => import('../games/cribbage/MatchBoard')),
  'chinese-checkers': lazy(() => import('../games/chinese-checkers/MatchBoard')),
  dominoes: lazy(() => import('../games/dominoes/MatchBoard')),
  'gin-rummy': lazy(() => import('../games/gin-rummy/MatchBoard')),
  backgammon: lazy(() => import('../games/backgammon/MatchBoard')),
  'go-fish': lazy(() => import('../games/go-fish/MatchBoard')),
  farkle: lazy(() => import('../games/farkle/MatchBoard')),
  mancala: lazy(() => import('../games/mancala/MatchBoard')),
  memory: lazy(() => import('../games/memory/MatchBoard')),
  tonk: lazy(() => import('../games/tonk/MatchBoard')),
  uno: lazy(() => import('../games/uno/MatchBoard')),
  yahtzee: lazy(() => import('../games/yahtzee/MatchBoard')),
};

export const boardFor = (game: string): Board | undefined =>
  Object.hasOwn(boards, game) ? (boards as Record<string, Board>)[game] : undefined;

export function LaterBoard({board: Board, match, online, busy, submit, next}: {
  board: Board; match: Match; online: boolean; busy: boolean; submit: (action: object) => Promise<void>; next: (reason?: string) => ReactNode;
}) {
  // An accepted action shows the new position a moment before `busy` ends. "Sending…" must not go with that position.
  const status = match.outcome !== null ? matchStatus(match) : !online ? 'Offline' : busy && needsMove(match) ? 'Sending…' : matchStatus(match);
  // A rematch replaces the board and the button that opened it. Carry its focus to the new board.
  const root = useRef<HTMLDivElement>(null), shown = useRef(match.id);
  useEffect(() => {
    if (shown.current !== match.id && (!document.activeElement || document.activeElement === document.body))
      root.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus({preventScroll: true});
    shown.current = match.id;
  }, [match.id]);
  return <div ref={root} className={online ? 'later-board' : 'later-board offline'}><Suspense fallback={<p role="status">Opening board…</p>}>
    <Board key={match.id} id={match.id} view={match.gameView} seat={match.seat} names={match.names}
      canAct={online && !busy && needsMove(match)} over={match.outcome !== null} submit={submit} status={status} next={next}/>
  </Suspense></div>;
}
