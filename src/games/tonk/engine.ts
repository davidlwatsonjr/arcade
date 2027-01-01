import {spokenCard} from '../../accessibility/cardSpeech';

export type Side = 0 | 1;
export type Suit = '♠' | '♥' | '♦' | '♣';
export type Card = {id: string; rank: number; suit: Suit};
export type Phase = 'draw' | 'action' | 'round-end';
type Pair<T> = [T, T];
export type State = {
  hands: Pair<Card[]>; deck: Card[]; discard: Card[]; melds: Pair<Card[][]>; turn: Side; phase: Phase; winner: Side | null;
  scores: Pair<number>; round: number; message: string; drawnDiscardId: string | null; started?: boolean;
  /** The card drawn this turn, from either pile. */
  drawnId?: string;
  /** How often the discard pile has become the stock this round. */
  reshuffles?: number;
  /** What the computer has done so far in its turn. */
  events?: string[];
};

const suits: Suit[] = ['♠', '♥', '♦', '♣'];
const unshuffled = (): Card[] => suits.flatMap(suit => Array.from({length: 13}, (_, i) => ({id: suit + (i + 1), rank: i + 1, suit})));
export const label = (rank: number) => ({1: 'A', 11: 'J', 12: 'Q', 13: 'K'})[rank] ?? String(rank);
export const pip = (card: Card) => Math.min(card.rank, 10);
export const total = (cards: Card[]) => cards.reduce((sum, card) => sum + pip(card), 0);
export const inOrder = (cards: Card[]) => [...cards].sort((a, b) => a.rank - b.rank || a.suit.localeCompare(b.suit));
export const spoken = (card: Card) => spokenCard(card.rank, card.suit);
/** "three 4s" or "2 to 5 of spades". */
export function spokenGroup(cards: Card[]) {
  const sorted = inOrder(cards), name = (card: Card) => spoken(card).split(' ')[0];
  return sorted[0].rank === sorted[1].rank ? `${cards.length === 3 ? 'three' : 'four'} ${name(sorted[0])}s` : `${name(sorted[0])} to ${spoken(sorted.at(-1)!)}`;
}
const points = (count: number) => count + (count === 1 ? ' point' : ' points');

export function shuffle(random = Math.random, cards = unshuffled()): Card[] {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

/** Three or four cards of one rank, or at least three of one suit in a row. The ace is low. */
export function meldValid(cards: Card[]): boolean {
  if (cards.length < 3 || new Set(cards.map(card => card.id)).size !== cards.length) return false;
  if (cards.every(card => card.rank === cards[0].rank)) return true;
  const ranks = cards.map(card => card.rank).sort((a, b) => a - b);
  return cards.every(card => card.suit === cards[0].suit) && ranks.every((rank, i) => i === 0 || rank === ranks[i - 1] + 1);
}
/** The melds on the table that a card fits. */
export const fits = (s: State, card: Card) => ([0, 1] as Side[]).flatMap(side =>
  s.melds[side].flatMap((group, index) => meldValid([...group, card]) ? [{side, index}] : []));

function settle(s: State, winner: Side, reason: string, bonus: number): State {
  const scores: Pair<number> = [...s.scores];
  scores[winner] += bonus;
  return {...s, phase: 'round-end', winner, scores, events: undefined, message: `${reason} ${winner ? 'The computer wins' : 'You win'} ${points(bonus)}.`};
}

export function fresh(random = Math.random, scores: Pair<number> = [0, 0], round = 1): State {
  const deck = shuffle(random), hands: Pair<Card[]> = [deck.splice(-5), deck.splice(-5)], discard = [deck.pop()!];
  const base: State = {deck, hands, discard, melds: [[], []], turn: 0, phase: 'draw', started: false, winner: null, scores: [...scores], round,
    message: 'Draw from the stock or discard pile.', drawnDiscardId: null};
  const [yours, theirs] = hands.map(hand => total(hand) === 50);
  if (yours) return settle(base, 0, theirs ? 'Natural Tonk for both! Both hands total 50, and that tie goes to you.' : 'Natural Tonk! Your five cards total 50.', 2);
  return theirs ? settle(base, 1, 'Natural Tonk for the computer! Its five cards total 50.', 2) : base;
}
export const newRound = (s: State): State => fresh(Math.random, s.scores, s.round + 1);

/** Records a step. The computer's steps are told together, once its turn ends. */
const tell = (s: State, yours: string, theirs: string): Pick<State, 'message' | 'events'> =>
  s.turn ? {message: s.message, events: [...s.events ?? [], theirs]} : {message: yours, events: undefined};
const theirTurn = (events: string[]) =>
  `The computer ${events.length > 1 ? events.slice(0, -1).join(', ') + ' and ' + events.at(-1) : events[0]}.`;

export function draw(s: State, from: 'stock' | 'discard'): State {
  if (s.phase !== 'draw') return s;
  let deck = [...s.deck], discard = [...s.discard], {reshuffles} = s;
  if (from === 'stock' && !deck.length) {
    if (discard.length <= 1) {
      const [yours, theirs] = s.hands.map(total);
      return settle(s, yours <= theirs ? 0 : 1, yours === theirs ? `The stock ran out. Both hands total ${yours}, and that tie goes to you.`
        : `The stock ran out, so the lower hand wins. You have ${yours} and the computer has ${theirs}.`, 1);
    }
    deck = shuffle(Math.random, discard.slice(0, -1));
    discard = discard.slice(-1);
    reshuffles = (reshuffles ?? 0) + 1;
  }
  const card = from === 'stock' ? deck.pop() : discard.pop();
  if (!card) return s;
  const hands: Pair<Card[]> = [[...s.hands[0]], [...s.hands[1]]];
  hands[s.turn].push(card);
  return {...s, deck, discard, hands, started: true, phase: 'action', drawnDiscardId: from === 'discard' ? card.id : null, drawnId: card.id, reshuffles,
    ...tell(s, `You ${from === 'stock' ? 'drew' : 'took'} the ${spoken(card)}.`, from === 'stock' ? 'drew from the stock' : `took the ${spoken(card)}`)};
}

/** Takes cards out of the hand of the player to move, onto the table. */
function lay(s: State, ids: string[], melds: State['melds'], yours: string, theirs: string): State {
  const hands: Pair<Card[]> = [[...s.hands[0]], [...s.hands[1]]];
  hands[s.turn] = hands[s.turn].filter(card => !ids.includes(card.id));
  const next: State = {...s, hands, melds, ...tell(s, yours, theirs)};
  return hands[s.turn].length ? next : out(next);
}
const out = (s: State) => settle(s, s.turn, s.turn ? `${theirTurn(s.events ?? [])} It went out with no cards left.` : 'You went out with no cards left!', 2);

export function meld(s: State, ids: string[]): State {
  if (s.phase !== 'action' || new Set(ids).size !== ids.length) return s;
  const cards = s.hands[s.turn].filter(card => ids.includes(card.id));
  if (cards.length !== ids.length || !meldValid(cards)) return s;
  const melds: State['melds'] = [[...s.melds[0]], [...s.melds[1]]];
  melds[s.turn].push(inOrder(cards));
  return lay(s, ids, melds, `You laid down ${spokenGroup(cards)}.`, `laid down ${spokenGroup(cards)}`);
}
export function layoff(s: State, id: string, side: Side, index: number): State {
  const card = s.phase === 'action' && s.hands[s.turn].find(held => held.id === id), group = s.melds[side][index];
  if (!card || !group || !meldValid([...group, card])) return s;
  const melds: State['melds'] = [s.melds[0].map(cards => [...cards]), s.melds[1].map(cards => [...cards])];
  melds[side][index] = inOrder([...group, card]);
  return lay(s, [id], melds, `You added the ${spoken(card)} to ${side ? 'the computer’s' : 'your'} meld.`,
    `added the ${spoken(card)} to ${side ? 'its own' : 'your'} meld`);
}

export function knock(s: State): State {
  if (s.phase === 'round-end') return s;
  const you = s.turn === 0, own = total(s.hands[s.turn]), other = total(s.hands[1 - s.turn]);
  const called = you ? `You knocked with ${own}. The computer has ${other}` : `${s.events ? theirTurn(s.events) + ' It' : 'The computer'} knocked with ${own}. You have ${other}`;
  if (own < other) return settle(s, s.turn, called + '.', 1);
  return settle(s, (1 - s.turn) as Side, called + (own === other ? ', and a tie goes against the player who knocked.' : ', which is lower: undercut!'), 2);
}

export function discardCard(s: State, id: string): State {
  const card = s.phase === 'action' && id !== s.drawnDiscardId && s.hands[s.turn].find(held => held.id === id);
  if (!card) return s;
  const hands: Pair<Card[]> = [[...s.hands[0]], [...s.hands[1]]];
  hands[s.turn] = hands[s.turn].filter(held => held.id !== id);
  const told = tell(s, `You discarded the ${spoken(card)}.`, `discarded the ${spoken(card)}`);
  const next: State = {...s, hands, discard: [...s.discard, card], drawnDiscardId: null, drawnId: undefined, ...told};
  if (!hands[s.turn].length) return out(next);
  return {...next, phase: 'draw', turn: (1 - s.turn) as Side, events: undefined,
    message: s.turn ? `${theirTurn(told.events!)} Your turn: draw a card.` : `${told.message} The computer’s turn.`};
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
