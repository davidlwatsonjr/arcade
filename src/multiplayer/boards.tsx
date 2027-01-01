import {Suspense, type ComponentType, type ReactNode} from 'react';
import type {Match} from './client';
import type {later} from './games';
import {matchStatus, needsMove} from './matchPresentation';

/** What every later game's board gets. The board shows the status and places the result action. */
export type MatchBoardProps<View, Action> = {
  /** What this seat may see: the result of view() in the game's server entry. */
  view: View;
  seat: number;
  names: readonly string[];
  /** False while offline, while sending, and whenever this seat cannot act. */
  canAct: boolean;
  submit: (action: Action) => void;
  status: string;
  /** The result and Rematch, once the match has ended. */
  next: ReactNode;
};
// Each game has its own view and action types; only its board and server entry know them.
type Board = ComponentType<MatchBoardProps<any, any>>;

/** One line for each later game: chess: lazy(() => import('../games/chess/MatchBoard')). */
const boards: Record<keyof typeof later, Board> = {};

export const boardFor = (game: string): Board | undefined =>
  Object.hasOwn(boards, game) ? (boards as Record<string, Board>)[game] : undefined;

export function LaterBoard({board: Board, match, online, busy, submit, next}: {
  board: Board; match: Match; online: boolean; busy: boolean; submit: (action: object) => void; next: ReactNode;
}) {
  const status = match.outcome !== null ? matchStatus(match) : !online ? 'Offline' : busy ? 'Sending…' : matchStatus(match);
  return <Suspense fallback={<p role="status">Opening board…</p>}>
    <Board key={match.id} view={match.gameView} seat={match.seat} names={match.names}
      canAct={online && !busy && needsMove(match)} submit={submit} status={status} next={next}/>
  </Suspense>;
}
