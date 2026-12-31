import {spokenCard} from '../../accessibility/cardSpeech';

export type Suit = 'S' | 'H' | 'D' | 'C';
export type Card = {id: string; rank: number; suit: Suit};
export type Side = 0 | 1;
export type Phase = 'discard' | 'peg' | 'round-end' | 'match-end';
export type Kind = 'fifteen' | 'thirty-one' | 'alike' | 'run' | 'flush' | 'nobs' | 'heels' | 'go' | 'last';
/** One thing that scores, and the cards that make it. */
export type Item = {kind: Kind; points: number; cards: Card[]};
export type State = {
  hands: [Card[], Card[]];
  /** The four cards each player kept, for counting after pegging. */
  original: [Card[], Card[]];
  crib: Card[]; deck: Card[]; starter: Card | null; dealer: Side; turn: Side; phase: Phase;
  scores: [number, number]; wins: [number, number]; round: number;
  count: number; sequence: Card[]; passed: [boolean, boolean]; last: Side | null; played: Card[];
  message: string; winner: Side | null;
  /** His heels and everything pegged this hand. */
  events?: (Item & {side: Side})[];
  /** The cards of the count that just ended, until the next card is played. */
  shown?: Card[];
  /** How many of the three hands were counted: the non-dealer's, the dealer's, then the crib. Older saves do not say. */
  counted?: number;
};

export const label = (rank: number) => rank === 1 ? 'A' : rank === 11 ? 'J' : rank === 12 ? 'Q' : rank === 13 ? 'K' : String(rank);
export const symbol: Record<Suit, string> = {S: '♠', H: '♥', D: '♦', C: '♣'};
export const pip = (card: Card) => Math.min(card.rank, 10);
export const nameCard = (card: Card) => spokenCard(card.rank, card.suit);
const other = (side: Side) => (1 - side) as Side;
const total = (cards: Card[]) => cards.reduce((sum, card) => sum + pip(card), 0);
export const points = (items: Item[]) => items.reduce((sum, item) => sum + item.points, 0);

export function deck(random = Math.random): Card[] {
  const suits: Suit[] = ['S', 'H', 'D', 'C'];
  const cards = suits.flatMap(suit => Array.from({length: 13}, (_, i) => ({id: suit + (i + 1), rank: i + 1, suit})));
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

export function start(scores: [number, number] = [0, 0], dealer: Side = 1, round = 1, wins: [number, number] = [0, 0]): State {
  const cards = deck(), hands: State['hands'] = [cards.splice(-6), cards.splice(-6)];
  return {hands, original: [[], []], crib: [], deck: cards, starter: null, dealer, turn: 0, phase: 'discard', scores, wins, round,
    count: 0, sequence: [], passed: [false, false], last: null, played: [], message: 'Choose two cards to send to the crib.', winner: null};
}

function combos<T>(list: T[], size: number): T[][] {
  if (!size) return [[]];
  if (list.length < size) return [];
  return [...combos(list.slice(1), size - 1).map(rest => [list[0], ...rest]), ...combos(list.slice(1), size)];
}
function isRun(cards: Card[]) {
  const ranks = cards.map(card => card.rank);
  return new Set(ranks).size === ranks.length && Math.max(...ranks) - Math.min(...ranks) === ranks.length - 1;
}
const alike = (cards: Card[]): Item => ({kind: 'alike', points: cards.length * (cards.length - 1), cards});

/** Everything a hand or crib scores with the starter. */
export function handItems(hand: Card[], starter: Card, crib = false): Item[] {
  const five = [...hand, starter], items: Item[] = [];
  for (let size = 2; size <= 5; size++) for (const cards of combos(five, size)) if (total(cards) === 15) items.push({kind: 'fifteen', points: 2, cards});
  for (const rank of new Set(five.map(card => card.rank))) {
    const same = five.filter(card => card.rank === rank);
    if (same.length > 1) items.push(alike(same));
  }
  for (let length = 5; length >= 3; length--) {
    const runs = combos(five, length).filter(isRun);
    for (const cards of runs) items.push({kind: 'run', points: length, cards});
    if (runs.length) break;
  }
  if (hand.length && hand.every(card => card.suit === hand[0].suit)) {
    if (starter.suit === hand[0].suit) items.push({kind: 'flush', points: 5, cards: five});
    else if (!crib) items.push({kind: 'flush', points: 4, cards: hand});
  }
  const nobs = hand.find(card => card.rank === 11 && card.suit === starter.suit);
  if (nobs) items.push({kind: 'nobs', points: 1, cards: [nobs]});
  return items;
}
export const scoreHand = (hand: Card[], starter: Card, crib = false) => points(handItems(hand, starter, crib));

/** What the last card of a pegging count scores. */
export function pegItems(sequence: Card[]): Item[] {
  const items: Item[] = [], count = total(sequence), last = sequence.at(-1)!;
  if (count === 15) items.push({kind: 'fifteen', points: 2, cards: sequence});
  if (count === 31) items.push({kind: 'thirty-one', points: 2, cards: sequence});
  let same = 1;
  while (same < sequence.length && sequence[sequence.length - 1 - same].rank === last.rank) same++;
  if (same > 1) items.push(alike(sequence.slice(-same)));
  for (let length = sequence.length; length >= 3; length--) if (isRun(sequence.slice(-length))) {
    items.push({kind: 'run', points: length, cards: sequence.slice(-length)});
    break;
  }
  return items;
}

const sameNames = ['Pair', 'Three of a kind', 'Four of a kind'];
const names: Record<Exclude<Kind, 'alike' | 'run' | 'flush'>, string> =
  {fifteen: 'Fifteen', 'thirty-one': 'Thirty-one', nobs: 'His nobs', heels: 'His heels', go: 'Go', last: 'Last card'};
export function itemText({kind, points, cards}: Item): string {
  const name = kind === 'alike' ? sameNames[cards.length - 2] : kind === 'run' ? `Run of ${cards.length}` : kind === 'flush' ? `Flush of ${cards.length}` : names[kind];
  return `${name} for ${points}`;
}

/** Adds the points, and ends the match at once at 121. */
function award(s: State, side: Side, items: Item[], message = ''): State {
  const scores: State['scores'] = [...s.scores];
  scores[side] += points(items);
  const next = {...s, scores, message: s.message + message};
  if (scores[side] < 121) return next;
  const wins: State['wins'] = [...s.wins];
  wins[side]++;
  return {...next, counted: s.counted ?? 0, wins, winner: side, phase: 'match-end', message: `${next.message && next.message + ' '}${side ? 'The computer wins' : 'You win'}, ${scores[side]} to ${scores[other(side)]}.`};
}
/** Awards points for pegging or his heels, and lists them. */
const pegPoints = (s: State, side: Side, items: Item[], message = items.map(item => ` ${itemText(item)}.`).join('')) =>
  items.length ? award({...s, events: [...(s.events ?? []), ...items.map(item => ({...item, side}))]}, side, items, message) : s;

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
  if (s.phase !== 'discard' || new Set(ids).size !== 2) return s;
  const yours = s.hands[0].filter(card => ids.includes(card.id));
  if (yours.length !== 2) return s;
  const theirs = computerDiscard(s.hands[1]), cards = s.deck.slice(), starter = cards.pop()!;
  const hands: State['hands'] = [s.hands[0].filter(card => !yours.includes(card)), s.hands[1].filter(card => !theirs.includes(card))];
  const next: State = {...s, hands, original: [hands[0].slice(), hands[1].slice()], crib: [...yours, ...theirs], deck: cards, starter,
    counted: 0, turn: other(s.dealer), phase: 'peg', message: `The starter is the ${nameCard(starter)}.`};
  return starter.rank === 11 ? pegPoints(next, s.dealer, [{kind: 'heels', points: 2, cards: [starter]}], ` His heels for 2: ${s.dealer ? 'the computer deals' : 'you deal'}.`) : next;
}

/** Ends a match that an older version let run on after a Go reached 121. */
export function settle(s: State): State {
  const side = s.scores[0] >= 121 ? 0 : 1;
  return s.phase === 'peg' && s.scores[side] >= 121 ? award({...s, message: ''}, side, []) : s;
}

const playable = (s: State, side: Side) => s.hands[side].filter(card => pip(card) + s.count <= 31);
export const allowed = (s: State, side: Side): Card[] => s.phase === 'peg' && s.turn === side ? playable(s, side) : [];

/** Starts a new count. The player who did not play the last card leads. */
const newCount = (s: State, last: Side): State =>
  ({...s, count: 0, sequence: [], shown: s.sequence, passed: [false, false], last: null, turn: other(last), message: s.message + ' A new count starts.'});

/** Finds who acts next. A player with no cards is passed over, and one who said Go is not asked again. */
function nextTurn(s: State): State {
  const waits = (side: Side) => s.passed[side] || !s.hands[side].length;
  if (!waits(s.turn)) return s;
  return !waits(other(s.turn)) && playable(s, other(s.turn)).length ? {...s, turn: other(s.turn)} : endCount(s);
}
/** Neither player can play: the last to play gets a point for Go. */
function endCount(s: State, saidGo = false): State {
  const last = s.last ?? other(s.turn);
  const scored = s.count ? pegPoints(s, last, [{kind: 'go', points: 1, cards: s.sequence.slice(-1)}], saidGo ? ` ${last ? 'The computer gets' : 'You get'} Go for 1.` : undefined) : s;
  return scored.phase === 'peg' ? nextTurn(newCount(scored, last)) : scored;
}

/** Counts the non-dealer's hand, the dealer's hand, then the crib. Stops at 121. */
function countHands(s: State): State {
  const dealer = s.dealer ? 'computer’s' : 'your';
  const hands: [Side, Card[], string][] = [
    [other(s.dealer), s.original[other(s.dealer)], s.dealer ? 'Your hand scores' : 'The computer’s hand scores'],
    [s.dealer, s.original[s.dealer], s.dealer ? 'the computer’s hand' : 'your hand'],
    [s.dealer, s.crib, s.dealer ? 'its crib' : 'your crib'],
  ];
  let next = s, counted = 0;
  const said: string[] = [];
  const listed = () => ` ${said.length < 2 ? said.join('') : `${said.slice(0, -1).join(', ')} and ${said.at(-1)}`}.`;
  for (const [side, cards, name] of hands) {
    const items = handItems(cards, s.starter!, counted === 2);
    said.push(`${name} ${points(items)}`);
    counted++;
    // The message is complete only once the counting stops.
    const scored = award({...next, message: s.message + listed()}, side, items);
    next = {...scored, counted};
    if (next.phase === 'match-end') return next;
  }
  return {...next, phase: 'round-end'};
}

export function peg(s: State, id: string): State {
  const {turn} = s, card = allowed(s, turn).find(card => card.id === id);
  if (!card) return s;
  const hands: State['hands'] = [s.hands[0].slice(), s.hands[1].slice()];
  hands[turn] = hands[turn].filter(card => card.id !== id);
  const sequence = [...s.sequence, card], count = total(sequence), items = pegItems(sequence);
  const next = pegPoints({...s, hands, sequence, count, shown: undefined, last: turn, played: [...s.played, card],
    message: `${turn ? 'The computer' : 'You'} played the ${nameCard(card)}. Count ${count}.`}, turn, items);
  if (next.phase !== 'peg') return next;
  if (hands.every(hand => !hand.length)) {
    const done = count === 31 ? next : pegPoints(next, turn, [{kind: 'last', points: 1, cards: [card]}]);
    return done.phase === 'peg' ? countHands(done) : done;
  }
  if (count === 31) return nextTurn(newCount(next, turn));
  // Alone after a Go: play on while a card fits.
  if (next.passed[other(turn)] || !hands[other(turn)].length) return playable(next, turn).length ? next : endCount(next);
  return nextTurn({...next, turn: other(turn)});
}

export function go(s: State): State {
  if (s.phase !== 'peg' || playable(s, s.turn).length) return s;
  const {turn} = s, passed: State['passed'] = [...s.passed];
  passed[turn] = true;
  const next = {...s, passed, message: turn ? 'The computer said Go.' : 'You said Go.'};
  return !s.passed[other(turn)] && playable(s, other(turn)).length ? {...next, turn: other(turn)} : endCount(next, true);
}

export function computer(s: State): State {
  if (s.phase !== 'peg' || s.turn !== 1) return s;
  const cards = allowed(s, 1);
  if (!cards.length) return go(s);
  const [best] = cards.map(card => {
    const sequence = [...s.sequence, card], count = total(sequence);
    return {card, value: points(pegItems(sequence)) * 10 + (count === 31 ? 10 : 0) - Math.abs(15 - count) * .1 + Math.random() * .05};
  }).sort((a, b) => b.value - a.value);
  return peg(s, best.card.id);
}

/** What just happened and what to do next. `refused` is a card you tried that cannot be used. */
export function statusText(s: State, refused?: string): string {
  if (s.phase === 'discard') return refused ? 'You already chose two cards. Unselect one first.' : `Choose two cards for ${s.dealer ? 'the computer’s' : 'your'} crib.`;
  const message = s.message.trim();
  if (s.phase !== 'peg') return message;
  if (s.turn) return `${message} The computer’s turn.`;
  const card = s.hands[0].find(card => card.id === refused);
  if (card && pip(card) + s.count > 31) return `The ${nameCard(card)} would make ${pip(card) + s.count}, over 31.`;
  return `${message} ${allowed(s, 0).length ? 'Your turn.' : 'None of your cards fit under 31. Say Go.'}`;
}
