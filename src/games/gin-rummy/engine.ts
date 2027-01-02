import {spokenCard} from '../../accessibility/cardSpeech';
import {targetWinner} from '../winningScore';
import * as rules from '../../../server/src/gin-rummy/engine.mjs';
import {deadwood, pip, type Card, type Round, type Side} from '../../../server/src/gin-rummy/engine.mjs';
export {arrange, byRank, deadwood, meld, pip, settle, type Arrangement, type Card, type Settlement, type Side, type Suit} from '../../../server/src/gin-rummy/engine.mjs';

// The rules are shared with matches. This file adds the texts and the computer player. You are seat 0.
/** `last` is the computer's last turn. */
export type State = Round & {message: string};

export const label = (rank: number) => rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank);
export const nameCard = (card: Card) => spokenCard(label(card.rank), card.suit);
export const deck = (random = Math.random): Card[] => rules.deck(random);

const opening = (name: string) => name === 'the computer' ? 'The computer' : name;
const list = (items: string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
export const voidText = 'Only two cards are left in the stock, so the round is void. No points.';
/** How a knock was scored. Side 0 is you, and `rival` names side 1. */
export function settlementText({side, knocker, defender, gin, undercut, points}: NonNullable<State['knock']>, rival = 'the computer'): string {
  const mine = side === 0, Rival = opening(rival), winner = undercut ? 1 - side : side;
  const laid = defender.layoffs.length ? ` laid off the ${list(defender.layoffs.map(nameCard))} and` : '';
  return `${undercut ? 'Undercut! ' : ''}${mine ? 'You' : Rival} ${gin ? 'went gin' : `knocked with ${knocker.points}`}. `
    + `${mine ? Rival : 'You'}${laid} ${mine ? 'has' : 'have'} ${defender.points}. `
    + `${gin ? `25 + ${defender.points}` : undercut ? `25 + ${knocker.points - defender.points}` : `${defender.points} − ${knocker.points}`} = ${points} points for ${winner ? rival : 'you'}.`;
}

export const start = (scores: [number, number] = [0, 0], round = 1, random = Math.random): State =>
  ({...rules.deal(scores, round, 0, random), message: 'Draw from the stock or the discard pile.'});

/** The points that win a game, in solo and in matches. */
export const winningScore = 100;
/** The side that has won the game, or null while it goes on. Always worked out from the scores. */
export const gameWinner = (s: Pick<State, 'phase' | 'scores'>) => s.phase === 'round-end' ? targetWinner(s.scores, winningScore) as Side | null : null;
/** Deals again with the same scores. A finished game has no next round. */
export const nextRound = (s: State): State => gameWinner(s) === null ? start(s.scores, s.round + 1) : s;

export function draw(s: State, source: 'stock' | 'discard'): State {
  const next = rules.draw(s, source);
  return next ? {...next, message: 'Choose a discard.'} : s;
}

export function discardCard(s: State, id: string, knock = false): State {
  const next = rules.discardCard(s, id, knock);
  if (!next) return s;
  const message = next.phase === 'draw' ? 'Next player draws.'
    : next.knock ? settlementText(next.knock) : voidText;
  // Your own turn needs no description.
  return {...next, last: s.turn ? next.last : undefined, message};
}

export function computer(s: State): State {
  if (s.turn !== 1 || s.phase === 'round-end') return s;
  if (s.phase === 'draw') {
    const top = s.discard.at(-1);
    return draw(s, top && deadwood([...s.hands[1], top]) <= deadwood(s.hands[1]) ? 'discard' : 'stock');
  }
  const [best] = s.hands[1].filter(card => card.id !== s.takenId).map(card => ({card, score: deadwood(s.hands[1].filter(other => other.id !== card.id))}))
    .sort((a, b) => a.score - b.score || pip(b.card) - pip(a.card));
  return best ? discardCard(s, best.card.id, best.score <= 10) : s;
}

/** The deadwood left in a hand after a card is discarded. */
export const deadwoodWithout = (hand: Card[], id: string) => deadwood(hand.filter(card => card.id !== id));
export const deadwoodAfter = (s: State, id: string) => deadwoodWithout(s.hands[0], id);

/** A draw, as both players may see it: only a card from the discard pile is named. */
export const drawnText = (who: string, took: Card | null) => `${opening(who)} ${took ? `took the ${nameCard(took)}` : 'drew from the stock'}`;
export const turnText = (who: string, {took, gave}: NonNullable<Round['last']>) => `${drawnText(who, took)} and discarded the ${nameCard(gave)}.`;
export const drawText = (top: Card | null | undefined) => `Draw from the stock${top ? ' or take the discard' : ''}.`;

/** What a discard would do, or which card you just drew. `chosen` is the card you have selected. */
export function discardText(hand: Card[], takenId: string | null, drawnId?: string | null, chosen?: string): string {
  const drawn = hand.find(card => card.id === (takenId ?? drawnId)), picked = hand.find(card => card.id === chosen);
  if (picked && picked.id === takenId) return `You just took the ${nameCard(picked)}, so you cannot discard it this turn.`;
  if (picked) {
    const left = deadwoodWithout(hand, picked.id);
    return `Discarding the ${nameCard(picked)} leaves ${left || 'no'} deadwood. ${left > 10 ? 'You need 10 or fewer to knock.' : left ? 'You can knock.' : 'Knock to go gin.'}`;
  }
  if (!drawn) return 'Choose a card to discard.';
  return takenId ? `You took the ${nameCard(drawn)}. Choose another card to discard.` : `You drew the ${nameCard(drawn)}. Choose a card to discard.`;
}

/** What just happened and what to do next. */
export function statusText(s: State, chosen?: string): string {
  if (s.phase === 'round-end') return s.message;
  if (s.turn === 1) return 'The computer is thinking.';
  if (s.phase === 'discard') return discardText(s.hands[0], s.takenId, s.drawnId, chosen);
  return (s.last ? turnText('the computer', s.last) + ' ' : '') + drawText(s.discard.at(-1));
}
