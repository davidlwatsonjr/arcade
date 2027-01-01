import { winner, type Player } from '../games/connect-four/engine';
import { outcome, type Cell } from '../games/tic-tac-toe/logic';
import { choices, reason } from '../games/hidden-rounds/rps';
import type { Match } from './client';

export function isInvitationPending(match:Match){return match.outcome===null&&(match.names.length===1||Boolean(match.replacementPending));}

export function invitationExpiry(match:Match){
  return match.replacementPending?.expires??match.invitationExpires??(match.created?match.created+172800000:undefined);
}
export function isInvitationExpired(match:Match,now=Date.now()){
  const expiry=invitationExpiry(match);
  return isInvitationPending(match)&&expiry!==undefined&&now>=expiry;
}

export function needsMove(match: Match) {
  return match.outcome === null && !match.replacementPending && match.names.length === 2 &&
    (match.canAct ?? (match.turn === match.seat || (match.turn === 0 && match.choice === null)));
}

/** The status while the other player is on turn. */
export const waiting = 'Waiting for opponent';

export function matchStatus(match: Match) {
  if (match.outcome === 'cancelled') return 'Invitation cancelled';
  if (match.outcome === 'draw') return 'Draw';
  if (match.outcome !== null) {
    const won = match.outcome === match.seat;
    if (match.finishReason === 'resigned') return won ? 'You won by resignation' : 'You resigned';
    if (match.finishReason === 'played') return won ? 'You won' : 'You lost';
    // The existing API encodes a resignation as a winner without a winning line.
    const {board} = match;
    if (!board) return won ? 'You won' : 'You lost';
    const cells = [null, 'X', 'O'] as const;
    const boardWinner = match.width === 3
      ? outcome(board.map(cell => cells[cell] as Cell))
      : winner(Array.from({ length: 6 }, (_, row) => board.slice(row * 7, row * 7 + 7) as Player[]));
    if (boardWinner === null || boardWinner === 0) {
      return won ? 'You won by resignation' : 'You resigned';
    }
    return won ? 'You won' : 'You lost';
  }
  if (isInvitationPending(match)) return isInvitationExpired(match)?'Invitation expired':'Invitation pending';
  return needsMove(match) ? 'Your turn' : waiting;
}

/** Why a round of Rock, Paper, Scissors ended as it did, once both choices are shown. */
export function revealReason({revealedChoices, seat}: Match) {
  return revealedChoices ? reason(revealedChoices[seat], revealedChoices[3 - seat]) : undefined;
}

/** The state of a round of Rock, Paper, Scissors. Never says which choice the opponent made before the reveal. */
export function choiceNote(match: Match) {
  if (match.game !== 'rock-paper-scissors') return;
  if (match.revealedChoices) return `${revealReason(match)}. ${matchStatus(match)}`;
  if (match.outcome !== null || isInvitationPending(match)) return;
  if (match.choice != null) return `You chose ${choices[match.choice]}. Waiting for your opponent to choose`;
  return match.opponentChosen ? 'Your opponent has chosen. Your turn' : 'Choose your move. Neither choice shows until both are made';
}

/** What a rematch changes. Players swap seats: the first seat starts, or sets the word in Hangman. */
export function rematchNote({game, seat}: Match) {
  if (['tic-tac-toe', 'connect-four', 'reversi', 'checkers', 'yahtzee', 'ultimate-tic-tac-toe', 'battleship', 'memory', 'uno', 'mancala', 'chinese-checkers', 'chess', 'farkle', 'go-fish'].includes(game)) return (seat === 2 ? 'You start' : 'Your opponent starts') + ' the rematch.';
  if (game === 'hangman') return (seat === 2 ? 'You set the word' : 'You guess') + ' in the rematch.';
}

export function groupMatches(matches: readonly Match[]) {
  const groups: Record<'Your turn' | 'Waiting' | 'Finished', Match[]> = {
    'Your turn': [], Waiting: [], Finished: [],
  };
  for (const match of [...matches].sort((a, b) => b.updated - a.updated || a.id.localeCompare(b.id))) {
    const group = match.outcome !== null ? 'Finished'
      : needsMove(match) ? 'Your turn' : 'Waiting';
    groups[group].push(match);
  }
  return groups;
}

// The API gives each completed match one deterministic successor.
export async function rematchId(matchId: string) {
  const encoded = new TextEncoder().encode('rematch:' + matchId);
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', encoded), 0, 16);
  const hash = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  return [hash.slice(0, 8), hash.slice(8, 12), hash.slice(12, 16), hash.slice(16, 20), hash.slice(20)].join('-');
}

export async function findRematches(matches: readonly Match[]) {
  const matchIds = new Set(matches.map(match => match.id));
  const previousIds = await Promise.all(matches.filter(match => match.outcome !== null && match.names.length === 2)
    .map(async match => (match.rematchStarted ?? matchIds.has(await rematchId(match.id))) ? match.id : null));
  return new Set(previousIds);
}
