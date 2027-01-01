import {spokenCard} from '../../accessibility/cardSpeech';
import * as rules from '../../../server/src/tonk/engine.mjs';
import {targetWinner} from '../winningScore';
import type {Card, Side, Table} from '../../../server/src/tonk/engine.mjs';
// The rules are shared with matches. This file adds the points, the texts and the computer player.
export {fits, inOrder, meldValid, pip, total} from '../../../server/src/tonk/engine.mjs';
export type {Card, Phase, Side, Suit} from '../../../server/src/tonk/engine.mjs';

const {fits, inOrder, isOut, meldValid, pip, total, unshuffled} = rules;
type Pair<T> = [T, T];

/** You are side 0 and the computer is side 1. */
export type State = Table & {
  winner: Side | null; scores: Pair<number>; round: number; message: string; started?: boolean;
  /** What the computer has done so far in its turn. */
  events?: string[];
  /** The winning score. Older saves have none and use the default. */
  target?: number;
};
export const targets = [5, 10, 20] as const;
export const targetOf = (s: Pick<State, 'target'>) => s.target ?? 10;
/** The side that has won the game, or null while it goes on. Always worked out from the scores. */
export const gameWinner = (s: Pick<State, 'phase' | 'scores' | 'target'>) => s.phase === 'round-end' ? targetWinner(s.scores, targetOf(s)) as Side | null : null;

export const label = (rank: number) => ({1: 'A', 11: 'J', 12: 'Q', 13: 'K'})[rank] ?? String(rank);
export const spoken = (card: Card) => spokenCard(card.rank, card.suit);
/** "three 4s" or "2 to 5 of spades". */
export function spokenGroup(cards: Card[]) {
  const sorted = inOrder(cards), name = (card: Card) => spoken(card).split(' ')[0];
  return sorted[0].rank === sorted[1].rank ? `${cards.length === 3 ? 'three' : 'four'} ${name(sorted[0])}s` : `${name(sorted[0])} to ${spoken(sorted.at(-1)!)}`;
}
const points = (count: number) => count + (count === 1 ? ' point' : ' points');

export const shuffle = (random = Math.random, cards?: Card[]): Card[] => rules.shuffle(random, cards);

function settle(s: State, winner: Side, reason: string, bonus: number): State {
  const scores: Pair<number> = [...s.scores];
  scores[winner] += bonus;
  return {...s, phase: 'round-end', winner, scores, events: undefined, message: `${reason} ${winner ? 'The computer wins' : 'You win'} ${points(bonus)}.`};
}

export function fresh(random = Math.random, scores: Pair<number> = [0, 0], round = 1, target?: number): State {
  const base: State = {...rules.deal(random), ...target !== undefined && {target}, started: false, winner: null, scores: [...scores], round, message: 'Draw from the stock or discard pile.'};
  const [yours, theirs] = rules.naturals(base.hands);
  if (yours) return settle(base, 0, theirs ? 'Natural Tonk for both! Both hands total 50, and that tie goes to you.' : 'Natural Tonk! Your five cards total 50.', 2);
  return theirs ? settle(base, 1, 'Natural Tonk for the computer! Its five cards total 50.', 2) : base;
}
/** Deals again with the same scores and target. A finished game has no next round. */
export const newRound = (s: State): State => gameWinner(s) === null ? fresh(Math.random, s.scores, s.round + 1, s.target) : s;
export const newGame = (target: number): State => fresh(Math.random, [0, 0], 1, target);

/** Records a step. The computer's steps are told together, once its turn ends. */
const tell = (s: State, yours: string, theirs: string): Pick<State, 'message' | 'events'> =>
  s.turn ? {message: s.message, events: [...s.events ?? [], theirs]} : {message: yours, events: undefined};
const theirTurn = (events: string[]) =>
  `The computer ${events.length > 1 ? events.slice(0, -1).join(', ') + ' and ' + events.at(-1) : events[0]}.`;

export function draw(s: State, from: 'stock' | 'discard'): State {
  const drawn = rules.drawCard(s, from, Math.random);
  if (!drawn) return s;
  const {card, table} = drawn;
  if (!card) {
    const [yours, theirs] = s.hands.map(total);
    return settle(s, yours <= theirs ? 0 : 1, yours === theirs ? `The stock ran out. Both hands total ${yours}, and that tie goes to you.`
      : `The stock ran out, so the lower hand wins. You have ${yours} and the computer has ${theirs}.`, 1);
  }
  return {...table, started: true,
    ...tell(s, `You ${from === 'stock' ? 'drew' : 'took'} the ${spoken(card)}.`, from === 'stock' ? 'drew from the stock' : `took the ${spoken(card)}`)};
}

/** After cards went from the hand of the player to move onto the table. */
function laid(s: State, table: State, yours: string, theirs: string): State {
  const next: State = {...table, ...tell(s, yours, theirs)};
  return isOut(next) ? out(next) : next;
}
const out = (s: State) => settle(s, s.turn, s.turn ? `${theirTurn(s.events ?? [])} It went out with no cards left.` : 'You went out with no cards left!', 2);

export function meld(s: State, ids: string[]): State {
  const done = rules.layMeld(s, ids);
  return done ? laid(s, done.table, `You laid down ${spokenGroup(done.cards)}.`, `laid down ${spokenGroup(done.cards)}`) : s;
}
export function layoff(s: State, id: string, side: Side, index: number): State {
  const done = rules.layOff(s, id, side, index);
  return done ? laid(s, done.table, `You added the ${spoken(done.card)} to ${side ? 'the computer’s' : 'your'} meld.`,
    `added the ${spoken(done.card)} to ${side ? 'its own' : 'your'} meld`) : s;
}

export function knock(s: State): State {
  if (s.phase === 'round-end') return s;
  const you = s.turn === 0, own = total(s.hands[s.turn]), other = total(s.hands[1 - s.turn]);
  const called = you ? `You knocked with ${own}. The computer has ${other}` : `${s.events ? theirTurn(s.events) + ' It' : 'The computer'} knocked with ${own}. You have ${other}`;
  const winner = rules.knockWinner(s);
  if (winner === s.turn) return settle(s, winner, called + '.', 1);
  return settle(s, winner, called + (own === other ? ', and a tie goes against the player who knocked.' : ', which is lower: undercut!'), 2);
}

export function discardCard(s: State, id: string): State {
  const done = rules.discardCard(s, id);
  if (!done) return s;
  const told = tell(s, `You discarded the ${spoken(done.card)}.`, `discarded the ${spoken(done.card)}`), next: State = {...done.table, ...told};
  // The turn does not pass after the last card.
  if (next.turn === s.turn) return out(next);
  return {...next, events: undefined, message: s.turn ? `${theirTurn(told.events!)} Your turn: draw a card.` : `${told.message} The computer’s turn.`};
}

function combos(cards: Card[]): Card[][] {
  const groups: Card[][] = [];
  for (let mask = 1; mask < 1 << cards.length; mask++) {
    const group = cards.filter((_, i) => mask & 1 << i);
    if (meldValid(group)) groups.push(group);
  }
  return groups;
}
/** The chance that the other hand is higher, from what the player to move can see: every card
 * that is not in their own hand, a meld or the discard pile is as likely to be there. */
export function knockOdds(s: State): number {
  const own = s.hands[s.turn], count = s.hands[1 - s.turn].length, limit = total(own);
  const seen = new Set([...own, ...s.discard, ...s.melds.flat(2)].map(card => card.id));
  const unseen = unshuffled().filter(card => !seen.has(card.id));
  // ways[n][sum]: how many hands of n unseen cards have that sum, up to the limit.
  const ways = Array.from({length: count + 1}, (_, n) => Array.from({length: limit + 1}, (_, sum) => Number(!n && !sum)));
  for (const card of unseen) for (let n = count; n > 0; n--) for (let sum = limit; sum >= pip(card); sum--) ways[n][sum] += ways[n - 1][sum - pip(card)];
  let hands = 1;
  for (let i = 0; i < count; i++) hands *= (unseen.length - i) / (i + 1);
  return 1 - ways[count].reduce((sum, n) => sum + n, 0) / hands;
}
/** A lost knock costs twice what a won one gains, so the odds must be better than two in three.
 * After a reshuffle, a low hand knocks anyway, and after three, any hand does. Two players who only wait
 * for each other could otherwise go on forever. */
const shouldKnock = (s: State) => (s.reshuffles ?? 0) >= 3 || total(s.hands[s.turn]) <= 5 && (!!s.reshuffles || knockOdds(s) > 2 / 3);

/** One step for the player to move, from its own hand and public cards only. */
export function autoStep(s: State): State {
  if (s.phase === 'round-end') return s;
  if (shouldKnock(s)) return knock(s);
  const hand = s.hands[s.turn], top = s.discard.at(-1);
  if (s.phase === 'draw') return draw(s, top && combos([...hand, top]).some(group => group.includes(top)) ? 'discard' : 'stock');
  const [best] = combos(hand).sort((a, b) => b.length - a.length || total(b) - total(a));
  if (best) return meld(s, best.map(card => card.id));
  for (const card of hand) for (const {side, index} of fits(s, card)) return layoff(s, card.id, side, index);
  const eligible = hand.filter(card => card.id !== s.drawnDiscardId);
  // The only card left was just taken from the discard pile, so it cannot go back.
  if (!eligible.length) return knock(s);
  // Keep pairs and nearby runs; discard expensive lone cards.
  const cost = (card: Card) => pip(card) * 3 - 10 * hand.filter(other => other.id !== card.id &&
    (other.rank === card.rank || other.suit === card.suit && Math.abs(other.rank - card.rank) <= 2)).length;
  return discardCard(s, eligible.reduce((worst, card) => cost(card) > cost(worst) ? card : worst).id);
}
export const computerStep = (s: State): State => s.turn === 1 ? autoStep(s) : s;
