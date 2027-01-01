// The Checkers rules, used by the solo game and by matches. engine.d.mts has the types.
export const initial = () => Array.from({ length: 8 }, (_, r) => Array.from({ length: 8 }, (_, c) => (r + c) % 2 === 1 ? (r < 3 ? -1 : r > 4 ? 1 : 0) : 0));
const inside = (r, c) => r >= 0 && r < 8 && c >= 0 && c < 8;
export function movesFor(b, side, only) {
    const moves = [];
    for (let r = 0; r < 8; r++)
        for (let c = 0; c < 8; c++) {
            if (only && (only[0] !== r || only[1] !== c))
                continue;
            const p = b[r][c];
            if (!p || Math.sign(p) !== side)
                continue;
            const directions = Math.abs(p) === 2 ? [-1, 1] : [-side];
            for (const dr of directions)
                for (const dc of [-1, 1]) {
                    const y = r + dr, x = c + dc;
                    if (!inside(y, x))
                        continue;
                    if (b[y][x] === 0 && !only)
                        moves.push({ from: [r, c], to: [y, x] });
                    else if (b[y][x] && Math.sign(b[y][x]) === -side && inside(y + dr, x + dc) && b[y + dr][x + dc] === 0)
                        moves.push({ from: [r, c], to: [y + dr, x + dc], capture: [y, x] });
                }
        }
    const jumps = moves.filter(m => m.capture);
    return jumps.length ? jumps : only ? [] : moves;
}
export function apply(b, m) {
    const next = b.map(row => [...row]);
    let p = next[m.from[0]][m.from[1]];
    next[m.from[0]][m.from[1]] = 0;
    if (m.capture)
        next[m.capture[0]][m.capture[1]] = 0;
    if (Math.abs(p) === 1 && (m.to[0] === 0 || m.to[0] === 7))
        p *= 2;
    next[m.to[0]][m.to[1]] = p;
    return next;
}
export function winner(b, turn) { return movesFor(b, turn).length ? 0 : (-turn); }
export const start = () => ({ board: initial(), turn: 1, forced: null, finished: 0 });
export const quietLimit = 80; // 40 moves by each side
const marks = { '0': '.', '1': 'm', '2': 'k', '-1': 'c', '-2': 'q' };
export const position = (b, turn) => turn + b.flat().map(p => marks[p]).join('');
export const crowns = (before, after, m) => before[m.from[0]][m.from[1]] !== after[m.to[0]][m.to[1]];
export function advance(game, m) {
    if (game.finished)
        return game;
    const { board: before, turn } = game, board = apply(before, m);
    const last = { side: turn, path: game.forced && game.last ? [...game.last.path, m.to] : [m.from, m.to],
        captured: [...(game.forced && game.last ? game.last.captured : []), ...(m.capture ? [m.capture] : [])] };
    // Crowning ends the turn, even when the new king could jump again.
    if (m.capture && !crowns(before, board, m) && movesFor(board, turn, m.to).length)
        return { ...game, board, forced: m.to, last };
    const other = -turn, irreversible = !!m.capture || Math.abs(before[m.from[0]][m.from[1]]) === 1;
    // A position from before a capture or an uncrowned move can never return, so the history restarts there.
    const seen = irreversible ? {} : { ...game.seen ?? { [position(before, turn)]: 1 } }, key = position(board, other);
    seen[key] = (seen[key] ?? 0) + 1;
    const quiet = irreversible ? 0 : (game.quiet ?? 0) + 1;
    const next = { ...game, board, turn: other, forced: null, last, seen, quiet };
    const won = winner(board, other);
    if (won)
        return { ...next, finished: won };
    const drawn = seen[key] >= 3 ? 'repetition' : quiet >= quietLimit ? 'moves' : null;
    return drawn ? { ...next, finished: 'draw', drawn } : next;
}
/** Plays one complete turn, from the first square to the last. Null when any step is illegal, or when the turn is not over or was over sooner. */
export function playTurn(game, path) {
    let next = game;
    for (let i = 1; i < path.length; i++) {
        if (i > 1 && !next.forced)
            return null;
        const [from, to] = [path[i - 1], path[i]].map(String);
        const move = movesFor(next.board, next.turn, next.forced ?? undefined).find(m => String(m.from) === from && String(m.to) === to);
        if (!move || next.finished)
            return null;
        next = advance(next, move);
    }
    return next === game || next.forced ? null : next;
}
