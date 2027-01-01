// The Dominoes rules, used by the solo game and by matches. engine.d.mts has the types.
export const pips = (hand) => hand.reduce((sum, t) => sum + t.a + t.b, 0);
export const makeSet = () => Array.from({ length: 7 }, (_, a) => Array.from({ length: 7 - a }, (_, i) => ({ a, b: a + i, id: `${a}-${a + i}` }))).flat();
/** The seat that starts: the one with the highest double, or else with the most pips on one tile. Equal pips go to the higher end. */
export function starter(hands) {
    const rank = (t) => t.a === t.b ? 1000 + t.a : (t.a + t.b) * 10 + Math.max(t.a, t.b);
    const best = hands.map(hand => Math.max(...hand.map(rank)));
    return best.indexOf(Math.max(...best));
}
/** Seven tiles for each seat. With fewer than four seats, the others stay out of play. */
export function deal(seats, random) {
    const deck = makeSet();
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    const hands = Array.from({ length: seats }, (_, seat) => deck.slice(seat * 7, seat * 7 + 7));
    return { hands, chain: [], left: null, right: null, turn: starter(hands), passes: 0 };
}
/** Every tile of a hand that fits, with each end it fits. The opening tile always goes to the right. */
export function options(s, hand) {
    if (s.left === null)
        return hand.map(tile => ({ tile, side: 'right' }));
    return hand.flatMap(tile => [
        ...(tile.a === s.left || tile.b === s.left ? [{ tile, side: 'left' }] : []),
        ...(tile.a === s.right || tile.b === s.right ? [{ tile, side: 'right' }] : [])
    ]);
}
/** Places a tile of the seat to move, or returns null when it does not fit there. */
export function place(s, id, side) {
    const tile = options(s, s.hands[s.turn]).find(x => x.tile.id === id && x.side === side)?.tile;
    if (!tile)
        return null;
    const chain = [...s.chain];
    let { left, right } = s;
    if (left === null) {
        left = tile.a;
        right = tile.b;
        chain.push(tile);
    }
    else if (side === 'left') {
        const outer = tile.a === left ? tile.b : tile.a;
        chain.unshift({ ...tile, a: outer, b: left });
        left = outer;
    }
    else {
        const outer = tile.a === right ? tile.b : tile.a;
        chain.push({ ...tile, a: right, b: outer });
        right = outer;
    }
    return { hands: s.hands.map(h => h.filter(t => t.id !== id)), chain, left, right, turn: (s.turn + 1) % s.hands.length, passes: 0 };
}
/** Passes, or returns null when a tile of the seat to move fits. */
export const passTurn = (s) => options(s, s.hands[s.turn]).length ? null : { turn: (s.turn + 1) % s.hands.length, passes: s.passes + 1 };
/** The seats with the fewest pips once every seat has passed in a row, or null while play goes on. */
export function blocked(s) {
    if (s.passes < s.hands.length)
        return null;
    const totals = s.hands.map(pips), low = Math.min(...totals);
    return totals.flatMap((total, seat) => total === low ? [seat] : []);
}
