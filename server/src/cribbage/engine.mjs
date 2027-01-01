/** Reaching this many points wins the match at once. */
export const winningScore = 121;
export const pip = (card) => Math.min(card.rank, 10);
const other = (side) => (1 - side);
const total = (cards) => cards.reduce((sum, card) => sum + pip(card), 0);
export const points = (items) => items.reduce((sum, item) => sum + item.points, 0);
export function deck(random) {
    const suits = ['S', 'H', 'D', 'C'];
    const cards = suits.flatMap(suit => Array.from({ length: 13 }, (_, i) => ({ id: suit + (i + 1), rank: i + 1, suit })));
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}
export function deal(scores, dealer, round, random) {
    const cards = deck(random), hands = [cards.splice(-6), cards.splice(-6)];
    return { hands, original: [[], []], crib: [], deck: cards, starter: null, dealer, turn: 0, phase: 'discard', scores, round,
        count: 0, sequence: [], passed: [false, false], last: null, played: [], winner: null };
}
export function combos(list, size) {
    if (!size)
        return [[]];
    if (list.length < size)
        return [];
    return [...combos(list.slice(1), size - 1).map(rest => [list[0], ...rest]), ...combos(list.slice(1), size)];
}
function isRun(cards) {
    const ranks = cards.map(card => card.rank);
    return new Set(ranks).size === ranks.length && Math.max(...ranks) - Math.min(...ranks) === ranks.length - 1;
}
const alike = (cards) => ({ kind: 'alike', points: cards.length * (cards.length - 1), cards });
/** Everything a hand or crib scores with the starter. */
export function handItems(hand, starter, crib = false) {
    const five = [...hand, starter], items = [];
    for (let size = 2; size <= 5; size++)
        for (const cards of combos(five, size))
            if (total(cards) === 15)
                items.push({ kind: 'fifteen', points: 2, cards });
    for (const rank of new Set(five.map(card => card.rank))) {
        const same = five.filter(card => card.rank === rank);
        if (same.length > 1)
            items.push(alike(same));
    }
    for (let length = 5; length >= 3; length--) {
        const runs = combos(five, length).filter(isRun);
        for (const cards of runs)
            items.push({ kind: 'run', points: length, cards });
        if (runs.length)
            break;
    }
    if (hand.length && hand.every(card => card.suit === hand[0].suit)) {
        if (starter.suit === hand[0].suit)
            items.push({ kind: 'flush', points: 5, cards: five });
        else if (!crib)
            items.push({ kind: 'flush', points: 4, cards: hand });
    }
    const nobs = hand.find(card => card.rank === 11 && card.suit === starter.suit);
    if (nobs)
        items.push({ kind: 'nobs', points: 1, cards: [nobs] });
    return items;
}
export const scoreHand = (hand, starter, crib = false) => points(handItems(hand, starter, crib));
/** What the last card of a pegging count scores. */
export function pegItems(sequence) {
    const items = [], count = total(sequence), last = sequence.at(-1);
    if (count === 15)
        items.push({ kind: 'fifteen', points: 2, cards: sequence });
    if (count === 31)
        items.push({ kind: 'thirty-one', points: 2, cards: sequence });
    let same = 1;
    while (same < sequence.length && sequence[sequence.length - 1 - same].rank === last.rank)
        same++;
    if (same > 1)
        items.push(alike(sequence.slice(-same)));
    for (let length = sequence.length; length >= 3; length--)
        if (isRun(sequence.slice(-length))) {
            items.push({ kind: 'run', points: length, cards: sequence.slice(-length) });
            break;
        }
    return items;
}
const add = (s, ...steps) => ({ ...s, steps: [...(s.steps ?? []), ...steps] });
/** Adds the points, and ends the match at once at the winning score. */
export function award(s, side, items) {
    const scores = [...s.scores];
    scores[side] += points(items);
    const next = { ...s, scores };
    return scores[side] < winningScore ? next : add({ ...next, counted: s.counted ?? 0, winner: side, phase: 'match-end' }, { kind: 'won', side });
}
/** Awards points for pegging or his heels, and lists them. */
const pegPoints = (s, side, items) => items.length
    ? award(add({ ...s, events: [...(s.events ?? []), ...items.map(item => ({ ...item, side }))] }, ...items.map(item => ({ kind: 'scored', side, item }))), side, items) : s;
/** Sends two cards to the crib. The second player to do so also turns the starter. Returns null when that is not allowed. */
export function discard(s, side, ids) {
    const given = s.hands[side].filter(card => ids.includes(card.id));
    if (s.phase !== 'discard' || s.hands[side].length !== 6 || ids.length !== 2 || given.length !== 2)
        return null;
    const hands = [...s.hands];
    hands[side] = hands[side].filter(card => !given.includes(card));
    const next = { ...s, hands, crib: side ? [...s.crib, ...given] : [...given, ...s.crib], steps: [] };
    if (hands[other(side)].length > 4)
        return next;
    const cards = s.deck.slice(), starter = cards.pop();
    const cut = add({ ...next, original: [hands[0].slice(), hands[1].slice()], deck: cards, starter, counted: 0, turn: other(s.dealer), phase: 'peg' }, { kind: 'starter', card: starter });
    return starter.rank === 11 ? pegPoints(cut, s.dealer, [{ kind: 'heels', points: 2, cards: [starter] }]) : cut;
}
const playable = (s, side) => s.hands[side].filter(card => pip(card) + s.count <= 31);
export const allowed = (s, side) => s.phase === 'peg' && s.turn === side ? playable(s, side) : [];
/** Starts a new count. The player who did not play the last card leads. */
const newCount = (s, last) => add({ ...s, count: 0, sequence: [], shown: s.sequence, passed: [false, false], last: null, turn: other(last) }, { kind: 'new-count' });
/** Finds who acts next. A player with no cards is passed over, and one who said Go is not asked again. */
function nextTurn(s) {
    const waits = (side) => s.passed[side] || !s.hands[side].length;
    if (!waits(s.turn))
        return s;
    return !waits(other(s.turn)) && playable(s, other(s.turn)).length ? { ...s, turn: other(s.turn) } : endCount(s);
}
/** Neither player can play: the last to play gets a point for Go. */
function endCount(s) {
    const last = s.last ?? other(s.turn);
    const scored = s.count ? pegPoints(s, last, [{ kind: 'go', points: 1, cards: s.sequence.slice(-1) }]) : s;
    return scored.phase === 'peg' ? nextTurn(newCount(scored, last)) : scored;
}
/** Counts the non-dealer's hand, the dealer's hand, then the crib. Stops once the match is won. */
function countHands(s) {
    const hands = [[other(s.dealer), s.original[other(s.dealer)]], [s.dealer, s.original[s.dealer]], [s.dealer, s.crib]];
    let next = s;
    const said = [];
    for (const [side, cards] of hands) {
        const items = handItems(cards, s.starter, said.length === 2);
        said.push(points(items));
        // The step is complete only once the counting stops.
        next = { ...award({ ...next, steps: [...(s.steps ?? []), { kind: 'counted', points: said.slice() }] }, side, items), counted: said.length };
        if (next.phase === 'match-end')
            return next;
    }
    return { ...next, phase: 'round-end' };
}
/** Plays a card for the seat to move. Returns null when that is not allowed. */
export function peg(s, id) {
    const { turn } = s, card = allowed(s, turn).find(card => card.id === id);
    if (!card)
        return null;
    const hands = [s.hands[0].slice(), s.hands[1].slice()];
    hands[turn] = hands[turn].filter(card => card.id !== id);
    const sequence = [...s.sequence, card], count = total(sequence), items = pegItems(sequence);
    const next = pegPoints({ ...s, hands, sequence, count, shown: undefined, last: turn, played: [...s.played, card], steps: [{ kind: 'played', side: turn, card, count }] }, turn, items);
    if (next.phase !== 'peg')
        return next;
    if (hands.every(hand => !hand.length)) {
        const done = count === 31 ? next : pegPoints(next, turn, [{ kind: 'last', points: 1, cards: [card] }]);
        return done.phase === 'peg' ? countHands(done) : done;
    }
    if (count === 31)
        return nextTurn(newCount(next, turn));
    // Alone after a Go: play on while a card fits.
    if (next.passed[other(turn)] || !hands[other(turn)].length)
        return playable(next, turn).length ? next : endCount(next);
    return nextTurn({ ...next, turn: other(turn) });
}
/** Says Go for the seat to move. Returns null while a card can be played. */
export function go(s) {
    if (s.phase !== 'peg' || playable(s, s.turn).length)
        return null;
    const { turn } = s, passed = [...s.passed];
    passed[turn] = true;
    const next = { ...s, passed, steps: [{ kind: 'go', side: turn }] };
    return !s.passed[other(turn)] && playable(s, other(turn)).length ? { ...next, turn: other(turn) } : endCount(next);
}
