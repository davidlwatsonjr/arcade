// The Uno rules, used by the solo game and by matches. engine.d.mts has the types.
export const colors = ['red', 'blue', 'green', 'yellow'];
export const advance = (seat, direction, steps, seats) => (seat + direction * steps + seats * 2) % seats;
function shuffle(cards, random) {
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}
export function deck(random) {
    let id = 0;
    const cards = [];
    for (const color of colors) {
        cards.push({ id: id++, color, kind: '0' });
        for (const kind of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'skip', 'reverse', 'draw2'])
            for (let n = 0; n < 2; n++)
                cards.push({ id: id++, color, kind });
    }
    for (const kind of ['wild', 'wild4'])
        for (let n = 0; n < 4; n++)
            cards.push({ id: id++, color: null, kind });
    return shuffle(cards, random);
}
/** Seven cards for each seat. The opening card is always a number. */
export function deal(seats, random) {
    const stock = deck(random), hands = Array.from({ length: seats }, () => stock.splice(-7));
    const discard = stock.splice(stock.findIndex(c => c.color !== null && /^[0-9]$/.test(c.kind)), 1);
    return { hands, stock, discard, color: discard[0].color, turn: 0, direction: 1, drawnId: null };
}
export function canPlay(s, c, who = s.turn) {
    const last = s.discard[s.discard.length - 1];
    if (!s.hands[who].some(x => x.id === c.id))
        return false;
    if (s.drawnId !== null && s.drawnId !== c.id)
        return false;
    if (c.kind === 'wild4')
        return !s.hands[who].some(x => x.id !== c.id && x.color === s.color);
    return c.color === null || c.color === s.color || c.kind === last.kind;
}
/** Gives a seat up to `n` cards. An empty stock is made again from the discard pile, except its top card. */
export function drawMany(s, who, n, random) {
    let stock = s.stock.slice(), discard = s.discard.slice();
    const hands = s.hands.map(h => h.slice());
    for (let i = 0; i < n; i++) {
        if (!stock.length && discard.length > 1) {
            const top = discard.pop();
            stock = shuffle(discard.slice(), random);
            discard = [top];
        }
        if (!stock.length)
            break;
        hands[who].push(stock.pop());
    }
    return { stock, discard, hands };
}
/** Plays a card, or returns null when it cannot be. `other` is the next seat. It still has to draw `penalty` cards, and
 * `missed` says whether it loses its turn. With two seats, a reverse does that too. */
export function playCard(s, id, choice) {
    const who = s.turn, seats = s.hands.length, card = s.hands[who].find(c => c.id === id);
    if (!card || !canPlay(s, card) || (card.color === null && (!choice || !colors.includes(choice))))
        return null;
    const reverse = card.kind === 'reverse', direction = reverse ? (s.direction === 1 ? -1 : 1) : s.direction;
    const penalty = card.kind === 'draw2' ? 2 : card.kind === 'wild4' ? 4 : 0, missed = card.kind === 'skip' || penalty > 0 || (reverse && seats === 2);
    return { card, penalty, missed, other: advance(who, direction, 1, seats), table: { hands: s.hands.map((h, i) => i === who ? h.filter(c => c.id !== id) : h.slice()),
            stock: s.stock, discard: [...s.discard, card], color: card.color ?? choice, direction, turn: advance(who, direction, missed ? 2 : 1, seats), drawnId: null } };
}
/** Draws one card, or returns null after an earlier draw in this turn. The turn stays only while the card can be played. */
export function drawCard(s, random) {
    if (s.drawnId !== null)
        return null;
    const who = s.turn, next = { ...s, ...drawMany(s, who, 1, random) }, hand = next.hands[who], turn = advance(who, s.direction, 1, s.hands.length);
    if (hand.length === s.hands[who].length)
        return { card: null, table: { ...s, turn } };
    const card = hand[hand.length - 1];
    return { card, table: canPlay(next, card) ? { ...next, drawnId: card.id } : { ...next, turn } };
}
/** Ends the turn after a draw, or returns null before one. */
export const passTurn = (s) => s.drawnId === null ? null : { drawnId: null, turn: advance(s.turn, s.direction, 1, s.hands.length) };
