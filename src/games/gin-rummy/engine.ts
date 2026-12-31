import {spokenCard} from '../../accessibility/cardSpeech';

export type Suit = '♠' | '♥' | '♦' | '♣';
export type Card = {id: string; rank: number; suit: Suit};
export type Side = 0 | 1;
/** A hand split into melds and the cards left over, with what those count. */
export type Arrangement = {melds: Card[][]; deadwood: Card[]; points: number};
/** How a knock was scored. */
export type Settlement = {knocker: Arrangement; defender: Arrangement & {layoffs: Card[]}; gin: boolean; undercut: boolean; points: number};
export type State = {
  hands: [Card[], Card[]]; stock: Card[]; discard: Card[]; turn: Side; phase: 'draw' | 'discard' | 'round-end';
  /** The card just taken from the discard pile, which cannot be discarded this turn. */
  takenId: string | null;
  scores: [number, number]; round: number; message: string; winner: Side | null;
  /** The card just drawn from either pile. */
  drawnId?: string;
  /** The computer's last turn: the card it took from the discard pile, if any, and its discard. */
  last?: {took: Card | null; gave: Card};
  /** Who knocked, and how it was scored. */
  knock?: {side: Side} & Settlement;
};

export const label = (rank: number) => rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank);
export const pip = (card: Card) => Math.min(card.rank, 10);
export const nameCard = (card: Card) => spokenCard(label(card.rank), card.suit);
export const byRank = (a: Card, b: Card) => a.rank - b.rank || a.suit.localeCompare(b.suit);
const total = (cards: Card[]) => cards.reduce((sum, card) => sum + pip(card), 0);

export function deck(random = Math.random): Card[] {
  const suits: Suit[] = ['♠', '♥', '♦', '♣'];
  const cards = suits.flatMap(suit => Array.from({length: 13}, (_, i) => ({id: suit + (i + 1), rank: i + 1, suit})));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function meld(cards: Card[]): boolean {
  if (cards.length < 3 || new Set(cards.map(card => card.id)).size !== cards.length) return false;
  if (cards.length <= 4 && cards.every(card => card.rank === cards[0].rank)) return true;
  if (!cards.every(card => card.suit === cards[0].suit)) return false;
  const ranks = cards.map(card => card.rank).sort((a, b) => a - b);
  return ranks.every((rank, i) => !i || rank === ranks[i - 1] + 1);
}

/** Every set and run that includes the first card. */
function meldsWithFirst(cards: Card[]): Card[][] {
  const [first, ...rest] = cards;
  const same = rest.filter(card => card.rank === first.rank);
  const sets = same.length < 2 ? [] : same.length === 2 ? [[first, ...same]] : [[first, ...same], ...same.map(out => [first, ...same.filter(card => card !== out)])];
  // Cards are in rank order, so the first card starts its run.
  const run = [first], runs: Card[][] = [];
  for (const card of rest) if (card.suit === first.suit && card.rank === run.at(-1)!.rank + 1) {
    run.push(card);
    if (run.length >= 3) runs.push([...run]);
  }
  return [...sets, ...runs];
}

/** Tries every way to split a hand into melds and other cards. */
function eachSplit(cards: Card[], visit: (melds: Card[][], others: Card[]) => void, melds: Card[][] = [], others: Card[] = []) {
  if (!cards.length) return visit(melds, others);
  for (const group of meldsWithFirst(cards)) eachSplit(cards.filter(card => !group.includes(card)), visit, [...melds, group], others);
  eachSplit(cards.slice(1), visit, melds, [...others, cards[0]]);
}

/** The melds that leave the least deadwood. */
export function arrange(hand: Card[]): Arrangement {
  let best: Arrangement | undefined;
  eachSplit([...hand].sort(byRank), (melds, deadwood) => {
    const points = total(deadwood);
    if (!best || points < best.points) best = {melds, deadwood, points};
  });
  return best!;
}
export const deadwood = (hand: Card[]) => arrange(hand).points;

/** Lays as many cards as possible on the melds. Runs come first: a card there can let another follow. */
function layOff(cards: Card[], onto: Card[][]) {
  const melds = onto.map(group => [...group]).sort((a, b) => Number(a[0].rank === a[1].rank) - Number(b[0].rank === b[1].rank));
  const laid: Card[] = [];
  let left = cards;
  for (;;) {
    const found = left.flatMap(card => melds.filter(group => meld([...group, card])).slice(0, 1).map(group => ({card, group})))
      .sort((a, b) => melds.indexOf(a.group) - melds.indexOf(b.group))[0];
    if (!found) return {laid, left};
    found.group.push(found.card);
    laid.push(found.card);
    left = left.filter(card => card !== found.card);
  }
}

/** Scores a knock. The defender gets the melds and layoffs that leave the least deadwood. */
export function settle(knocking: Card[], defending: Card[]): Settlement {
  const knocker = arrange(knocking), gin = knocker.points === 0;
  let defender: Settlement['defender'] = {...arrange(defending), layoffs: []};
  if (!gin) eachSplit([...defending].sort(byRank), (melds, others) => {
    const {laid, left} = layOff(others, knocker.melds), points = total(left);
    if (points < defender.points) defender = {melds, layoffs: laid, deadwood: left, points};
  });
  const undercut = !gin && defender.points <= knocker.points;
  return {knocker, defender, gin, undercut, points: gin ? 25 + defender.points : undercut ? 25 + knocker.points - defender.points : defender.points - knocker.points};
}

const list = (items: string[]) => items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
function settlementText({side, knocker, defender, gin, undercut, points}: NonNullable<State['knock']>): string {
  const mine = side === 0, winner = undercut ? 1 - side : side;
  const laid = defender.layoffs.length ? ` laid off the ${list(defender.layoffs.map(nameCard))} and` : '';
  return `${undercut ? 'Undercut! ' : ''}${mine ? 'You' : 'The computer'} ${gin ? 'went gin' : `knocked with ${knocker.points}`}. `
    + `${mine ? 'The computer' : 'You'}${laid} ${mine ? 'has' : 'have'} ${defender.points}. `
    + `${gin ? `25 + ${defender.points}` : undercut ? `25 + ${knocker.points - defender.points}` : `${defender.points} − ${knocker.points}`} = ${points} points for ${winner ? 'the computer' : 'you'}.`;
}

export function start(scores: [number, number] = [0, 0], round = 1, random = Math.random): State {
  const stock = deck(random), hands: [Card[], Card[]] = [stock.splice(-10), stock.splice(-10)], discard = [stock.pop()!];
  return {hands, stock, discard, turn: 0, phase: 'draw', takenId: null, scores, round, message: 'Draw from the stock or the discard pile.', winner: null};
}

export function draw(s: State, source: 'stock' | 'discard'): State {
  if (s.phase !== 'draw') return s;
  const stock = s.stock.slice(), discard = s.discard.slice();
  const card = (source === 'stock' ? stock : discard).pop();
  if (!card) return s;
  const hands: State['hands'] = [s.hands[0].slice(), s.hands[1].slice()];
  hands[s.turn].push(card);
  return {...s, stock, discard, hands, phase: 'discard', takenId: source === 'discard' ? card.id : null, drawnId: card.id, message: 'Choose a discard.'};
}

export function discardCard(s: State, id: string, knock = false): State {
  if (s.phase !== 'discard' || id === s.takenId) return s;
  const card = s.hands[s.turn].find(card => card.id === id);
  if (!card) return s;
  const other = (1 - s.turn) as Side;
  const hands: State['hands'] = [s.hands[0].slice(), s.hands[1].slice()];
  hands[s.turn] = hands[s.turn].filter(card => card.id !== id);
  const took = s.hands[s.turn].find(card => card.id === s.takenId) ?? null;
  const next: State = {...s, hands, discard: [...s.discard, card], takenId: null, drawnId: undefined, last: s.turn ? {took, gave: card} : undefined};
  if (knock) {
    const settlement = settle(hands[s.turn], hands[other]);
    if (settlement.knocker.points > 10) return s;
    const winner = settlement.undercut ? other : s.turn, scores: State['scores'] = [...s.scores];
    scores[winner] += settlement.points;
    const done = {side: s.turn, ...settlement};
    return {...next, scores, phase: 'round-end', winner, knock: done, message: settlementText(done)};
  }
  if (s.stock.length <= 2) return {...next, phase: 'round-end', winner: null, message: 'Only two cards are left in the stock, so the round is void. No points.'};
  return {...next, turn: other, phase: 'draw', message: 'Next player draws.'};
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
