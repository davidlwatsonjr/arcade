export const pip = (card) => Math.min(card.rank, 10);
export const byRank = (a, b) => a.rank - b.rank || a.suit.localeCompare(b.suit);
const total = (cards) => cards.reduce((sum, card) => sum + pip(card), 0);
export function deck(random) {
    const suits = ['♠', '♥', '♦', '♣'];
    const cards = suits.flatMap(suit => Array.from({ length: 13 }, (_, i) => ({ id: suit + (i + 1), rank: i + 1, suit })));
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}
export function meld(cards) {
    if (cards.length < 3 || new Set(cards.map(card => card.id)).size !== cards.length)
        return false;
    if (cards.length <= 4 && cards.every(card => card.rank === cards[0].rank))
        return true;
    if (!cards.every(card => card.suit === cards[0].suit))
        return false;
    const ranks = cards.map(card => card.rank).sort((a, b) => a - b);
    return ranks.every((rank, i) => !i || rank === ranks[i - 1] + 1);
}
/** Every set and run that includes the first card. */
function meldsWithFirst(cards) {
    const [first, ...rest] = cards;
    const same = rest.filter(card => card.rank === first.rank);
    const sets = same.length < 2 ? [] : same.length === 2 ? [[first, ...same]] : [[first, ...same], ...same.map(out => [first, ...same.filter(card => card !== out)])];
    // Cards are in rank order, so the first card starts its run.
    const run = [first], runs = [];
    for (const card of rest)
        if (card.suit === first.suit && card.rank === run.at(-1).rank + 1) {
            run.push(card);
            if (run.length >= 3)
                runs.push([...run]);
        }
    return [...sets, ...runs];
}
/** Tries every way to split a hand into melds and other cards. */
function eachSplit(cards, visit, melds = [], others = []) {
    if (!cards.length)
        return visit(melds, others);
    for (const group of meldsWithFirst(cards))
        eachSplit(cards.filter(card => !group.includes(card)), visit, [...melds, group], others);
    eachSplit(cards.slice(1), visit, melds, [...others, cards[0]]);
}
/** The melds that leave the least deadwood. */
export function arrange(hand) {
    let best;
    eachSplit([...hand].sort(byRank), (melds, deadwood) => {
        const points = total(deadwood);
        if (!best || points < best.points)
            best = { melds, deadwood, points };
    });
    return best;
}
export const deadwood = (hand) => arrange(hand).points;
/** Lays as many cards as possible on the melds. Runs come first: a card there can let another follow. */
function layOff(cards, onto) {
    const melds = onto.map(group => [...group]).sort((a, b) => Number(a[0].rank === a[1].rank) - Number(b[0].rank === b[1].rank));
    const laid = [];
    let left = cards;
    for (;;) {
        const found = left.flatMap(card => melds.filter(group => meld([...group, card])).slice(0, 1).map(group => ({ card, group })))
            .sort((a, b) => melds.indexOf(a.group) - melds.indexOf(b.group))[0];
        if (!found)
            return { laid, left };
        found.group.push(found.card);
        laid.push(found.card);
        left = left.filter(card => card !== found.card);
    }
}
/** Scores a knock. The defender gets the melds and layoffs that leave the least deadwood. */
export function settle(knocking, defending) {
    const knocker = arrange(knocking), gin = knocker.points === 0;
    let defender = { ...arrange(defending), layoffs: [] };
    if (!gin)
        eachSplit([...defending].sort(byRank), (melds, others) => {
            const { laid, left } = layOff(others, knocker.melds), points = total(left);
            if (points < defender.points)
                defender = { melds, layoffs: laid, deadwood: left, points };
        });
    const undercut = !gin && defender.points <= knocker.points;
    return { knocker, defender, gin, undercut, points: gin ? 25 + defender.points : undercut ? 25 + knocker.points - defender.points : defender.points - knocker.points };
}
export function deal(scores, round, turn, random) {
    const stock = deck(random), hands = [stock.splice(-10), stock.splice(-10)], discard = [stock.pop()];
    return { hands, stock, discard, turn, phase: 'draw', takenId: null, scores, round, winner: null };
}
/** Draws for the seat to move, or returns null when that is not allowed. */
export function draw(s, source) {
    if (s.phase !== 'draw')
        return null;
    const stock = s.stock.slice(), discard = s.discard.slice();
    const card = (source === 'stock' ? stock : discard).pop();
    if (!card)
        return null;
    const hands = [s.hands[0].slice(), s.hands[1].slice()];
    hands[s.turn].push(card);
    return { ...s, stock, discard, hands, phase: 'discard', takenId: source === 'discard' ? card.id : null, drawnId: card.id };
}
/** Discards, and knocks if asked. Returns null when that is not allowed. */
export function discardCard(s, id, knock) {
    if (s.phase !== 'discard' || id === s.takenId)
        return null;
    const card = s.hands[s.turn].find(card => card.id === id);
    if (!card)
        return null;
    const other = (1 - s.turn);
    const hands = [s.hands[0].slice(), s.hands[1].slice()];
    hands[s.turn] = hands[s.turn].filter(card => card.id !== id);
    const took = s.hands[s.turn].find(card => card.id === s.takenId) ?? null;
    const next = { ...s, hands, discard: [...s.discard, card], takenId: null, drawnId: undefined, last: { took, gave: card } };
    if (knock) {
        const settlement = settle(hands[s.turn], hands[other]);
        if (settlement.knocker.points > 10)
            return null;
        const winner = settlement.undercut ? other : s.turn, scores = [...s.scores];
        scores[winner] += settlement.points;
        return { ...next, scores, phase: 'round-end', winner, knock: { side: s.turn, ...settlement } };
    }
    if (s.stock.length <= 2)
        return { ...next, phase: 'round-end', winner: null };
    return { ...next, turn: other, phase: 'draw' };
}
