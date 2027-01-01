// The Memory rules, used by the solo game and by matches. engine.d.mts has the types.
/** A shuffled board: the symbol number on each tile, with two tiles for each. */
export function shuffled(size, random) {
    const cards = Array.from({ length: size }, (_, i) => i % (size / 2));
    for (let i = cards.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [cards[i], cards[j]] = [cards[j], cards[i]];
    }
    return cards;
}
/** Turns one tile over, or returns null when it cannot be. The second tile says whether the two are a pair. */
export function flip({ cards, open, matched }, tile) {
    if (!Number.isInteger(tile) || tile < 0 || tile >= cards.length || open.length === 2 || open.includes(tile) || matched.includes(tile))
        return null;
    if (!open.length)
        return { open: [tile] };
    return { open: [open[0], tile], pair: cards[open[0]] === cards[tile] };
}
