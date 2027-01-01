import {spokenCard} from '../../accessibility/cardSpeech';
import * as rules from '../../../server/src/gin-rummy/engine.mjs';
import {deadwood, pip, type Card, type Round} from '../../../server/src/gin-rummy/engine.mjs';
export {arrange, byRank, deadwood, meld, pip, settle, type Arrangement, type Card, type Settlement, type Side, type Suit} from '../../../server/src/gin-rummy/engine.mjs';

// The rules are shared with matches. This file adds the texts and the computer player. You are seat 0.
/** `last` is the computer's last turn. */
export type State = Round & {message: string};

export const label = (rank: number) => rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank);
export const nameCard = (card: Card) => spokenCard(label(card.rank), card.suit);
export const deck = (random = Math.random): Card[] => rules.deck(random);

const list = (items: string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
function settlementText({side, knocker, defender, gin, undercut, points}: NonNullable<State['knock']>): string {
  const mine = side === 0, winner = undercut ? 1 - side : side;
  const laid = defender.layoffs.length ? ` laid off the ${list(defender.layoffs.map(nameCard))} and` : '';
  return `${undercut ? 'Undercut! ' : ''}${mine ? 'You' : 'The computer'} ${gin ? 'went gin' : `knocked with ${knocker.points}`}. `
    + `${mine ? 'The computer' : 'You'}${laid} ${mine ? 'has' : 'have'} ${defender.points}. `
    + `${gin ? `25 + ${defender.points}` : undercut ? `25 + ${knocker.points - defender.points}` : `${defender.points} − ${knocker.points}`} = ${points} points for ${winner ? 'the computer' : 'you'}.`;
}

export const start = (scores: [number, number] = [0, 0], round = 1, random = Math.random): State =>
  ({...rules.deal(scores, round, 0, random), message: 'Draw from the stock or the discard pile.'});

export function draw(s: State, source: 'stock' | 'discard'): State {
  const next = rules.draw(s, source);
  return next ? {...next, message: 'Choose a discard.'} : s;
}

export function discardCard(s: State, id: string, knock = false): State {
  const next = rules.discardCard(s, id, knock);
  if (!next) return s;
  const message = next.phase === 'draw' ? 'Next player draws.'
    : next.knock ? settlementText(next.knock) : 'Only two cards are left in the stock, so the round is void. No points.';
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

/** The deadwood left after you discard a card. */
export const deadwoodAfter = (s: State, id: string) => deadwood(s.hands[0].filter(card => card.id !== id));

/** What just happened and what to do next. `chosen` is the card you have selected. */
export function statusText(s: State, chosen?: string): string {
  if (s.phase === 'round-end') return s.message;
  if (s.turn === 1) return 'The computer is thinking.';
  if (s.phase === 'draw') {
    const top = s.discard.at(-1), {last} = s;
    const before = last ? `The computer ${last.took ? `took the ${nameCard(last.took)}` : 'drew from the stock'} and discarded the ${nameCard(last.gave)}. ` : '';
    return `${before}Draw from the stock${top ? ' or take the discard' : ''}.`;
  }
  const drawn = s.hands[0].find(card => card.id === (s.takenId ?? s.drawnId)), picked = s.hands[0].find(card => card.id === chosen);
  if (picked && picked.id === s.takenId) return `You just took the ${nameCard(picked)}, so you cannot discard it this turn.`;
  if (picked) {
    const left = deadwoodAfter(s, picked.id);
    return `Discarding the ${nameCard(picked)} leaves ${left || 'no'} deadwood. ${left > 10 ? 'You need 10 or fewer to knock.' : left ? 'You can knock.' : 'Knock to go gin.'}`;
  }
  if (!drawn) return 'Choose a card to discard.';
  return s.takenId ? `You took the ${nameCard(drawn)}. Choose another card to discard.` : `You drew the ${nameCard(drawn)}. Choose a card to discard.`;
}
