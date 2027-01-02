import {spokenCard} from '../../accessibility/cardSpeech';
import * as rules from '../../../server/src/cribbage/engine.mjs';
import {allowed, combos, handItems, pegItems, pip, points, winningScore, type Card, type Hand, type Item, type Kind, type Side, type Step, type Suit} from '../../../server/src/cribbage/engine.mjs';
export {allowed, handItems, pegItems, pip, points, scoreHand, type Card, type Hand, type Item, type Kind, type Phase, type Side, type Step, type Suit} from '../../../server/src/cribbage/engine.mjs';

// The rules are shared with matches. This file adds the texts, the wins and the computer player. You are seat 0.
export type State = Hand & {wins: [number, number]; message: string};

export const label = (rank: number) => rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank);
export const symbol: Record<Suit, string> = {S: '♠', H: '♥', D: '♦', C: '♣'};
export const nameCard = (card: Card) => spokenCard(card.rank, card.suit);
export const deck = (random = Math.random): Card[] => rules.deck(random);

export const start = (scores: [number, number] = [0, 0], dealer: Side = 1, round = 1, wins: [number, number] = [0, 0]): State =>
  ({...rules.deal(scores, dealer, round, Math.random), wins, message: 'Choose two cards to send to the crib.'});

const sameNames = ['Pair', 'Three of a kind', 'Four of a kind'];
const names: Record<Exclude<Kind, 'alike' | 'run' | 'flush'>, string> =
  {fifteen: 'Fifteen', 'thirty-one': 'Thirty-one', nobs: 'His nobs', heels: 'His heels', go: 'Go', last: 'Last card'};
export function itemText({kind, points, cards}: Item): string {
  const name = kind === 'alike' ? sameNames[cards.length - 2] : kind === 'run' ? `Run of ${cards.length}` : kind === 'flush' ? `Flush of ${cards.length}` : names[kind];
  return `${name} for ${points}`;
}

const list = (items: string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

/** What happened, in words. Side 0 is you, and `rival` names side 1. */
export function stepsText(steps: Step[], {dealer, scores}: Pick<Hand, 'dealer' | 'scores'>, rival = 'the computer'): string {
  const computer = rival === 'the computer', Rival = computer ? 'The computer' : rival;
  return steps.map((step, at) => {
    switch (step.kind) {
      case 'starter': return `The starter is the ${nameCard(step.card)}.`;
      case 'played': return `${step.side ? Rival : 'You'} played the ${nameCard(step.card)}. Count ${step.count}.`;
      case 'go': return `${step.side ? Rival : 'You'} said Go.`;
      case 'new-count': return 'A new count starts.';
      case 'won': return `${step.side ? `${Rival} wins` : 'You win'}, ${scores[step.side]} to ${scores[1 - step.side]}.`;
      case 'counted': {
        const names = dealer ? ['Your hand scores', `${rival}’s hand`, `${computer ? 'its' : 'their'} crib`] : [`${Rival}’s hand scores`, 'your hand', 'your crib'];
        return list(step.points.map((points, i) => `${names[i]} ${points}`)) + '.';
      }
      case 'scored':
        if (step.item.kind === 'heels') return `His heels for 2: ${step.side ? `${rival} deals` : 'you deal'}.`;
        if (step.item.kind === 'go' && steps[at - 1]?.kind === 'go') return `${step.side ? `${Rival} gets` : 'You get'} Go for 1.`;
        return `${itemText(step.item)}.`;
    }
  }).join(' ');
}

/** The next position with its message, or the same one when the move was not allowed. */
function told(before: State, next: State | null): State {
  if (!next) return before;
  const {steps = [], ...s} = next, wins: State['wins'] = [...s.wins];
  if (s.winner !== null) wins[s.winner]++;
  return {...s, wins, message: stepsText(steps, s)};
}

/** The two cards the computer sends to the crib. */
function computerDiscard(hand: Card[]): Card[] {
  let keep: Card[] = [], high = -Infinity;
  for (const cards of combos(hand, 4)) {
    let value = 0;
    for (const card of cards) {
      if (card.rank === 5) value += 3;
      for (const mate of cards) if (mate !== card) value += Number(mate.rank === card.rank) + Number(mate.suit === card.suit && Math.abs(mate.rank - card.rank) <= 2);
    }
    if (value > high) {high = value; keep = cards;}
  }
  return hand.filter(card => !keep.includes(card));
}

export function discard(s: State, ids: string[]): State {
  const yours = rules.discard(s, 0, ids);
  return told(s, yours && rules.discard(yours, 1, computerDiscard(s.hands[1]).map(card => card.id)));
}
export const peg = (s: State, id: string): State => told(s, rules.peg(s, id));
export const go = (s: State): State => told(s, rules.go(s));

/** Ends a match that an older version let run on after a Go reached 121. */
export function settle(s: State): State {
  const side = s.scores[0] >= winningScore ? 0 : 1;
  return s.phase === 'peg' && s.scores[side] >= winningScore ? told(s, rules.award(s, side, [])) : s;
}

export function computer(s: State): State {
  if (s.phase !== 'peg' || s.turn !== 1) return s;
  const cards = allowed(s, 1);
  if (!cards.length) return go(s);
  const [best] = cards.map(card => {
    const sequence = [...s.sequence, card], count = s.count + pip(card);
    return {card, value: points(pegItems(sequence)) * 10 + (count === 31 ? 10 : 0) - Math.abs(15 - count) * .1 + Math.random() * .05};
  }).sort((a, b) => b.value - a.value);
  return peg(s, best.card.id);
}

/** Why a card you tried cannot be used, and when to say Go. */
export const fullText = 'You already chose two cards. Unselect one first.';
export const overText = (card: Card, count: number) => `The ${nameCard(card)} would make ${pip(card) + count}, over 31.`;
export const goText = 'None of your cards fit under 31. Say Go.';

/** What just happened and what to do next. `refused` is a card you tried that cannot be used. */
export function statusText(s: State, refused?: string): string {
  if (s.phase === 'discard') return refused ? fullText : `Choose two cards for ${s.dealer ? 'the computer’s' : 'your'} crib.`;
  const message = s.message.trim();
  if (s.phase !== 'peg') return message;
  if (s.turn) return `${message} The computer’s turn.`;
  const card = s.hands[0].find(card => card.id === refused);
  if (card && pip(card) + s.count > 31) return overText(card, s.count);
  return `${message} ${allowed(s, 0).length ? 'Your turn.' : goText}`;
}
