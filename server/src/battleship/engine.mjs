// The Battleship rules, used by the solo game and by matches. engine.d.mts has the types.
export const sizes = [5, 4, 3, 3, 2];
export const names = ['carrier', 'battleship', 'cruiser', 'submarine', 'destroyer'];
export const water = () => Array(100).fill(-1);
export const fleetOf = (ships) => ({ ships, shots: Array(100).fill(false) });
/** The squares a ship covers from its first square, or null when it leaves the board. */
function squares(id, bow, direction) {
    const row = Math.floor(bow / 10), column = bow % 10, size = sizes[id];
    if (bow < 0 || bow >= 100 || (direction === 'across' ? column : row) + size > 10)
        return null;
    return Array.from({ length: size }, (_, i) => bow + i * (direction === 'across' ? 1 : 10));
}
/** The layout with one ship placed or moved, or null when it does not fit there. */
export function put(ships, id, bow, direction) {
    const site = squares(id, bow, direction);
    if (!site || site.some(i => ships[i] !== -1 && ships[i] !== id))
        return null;
    const next = ships.map(ship => ship === id ? -1 : ship);
    site.forEach(i => { next[i] = id; });
    return next;
}
export function fleet(random) {
    let ships = water();
    sizes.forEach((_, id) => {
        for (let t = 0; t < 2000; t++) {
            const direction = random() < .5 ? 'across' : 'down', row = Math.floor(random() * 10), column = Math.floor(random() * 10);
            const next = put(ships, id, row * 10 + column, direction);
            if (next) {
                ships = next;
                return;
            }
        }
        throw Error('Unable to place fleet');
    });
    return fleetOf(ships);
}
export const unplaced = (ships) => sizes.flatMap((_, id) => ships.includes(id) ? [] : [id]);
export function siteOf(ships, id) {
    const bow = ships.indexOf(id);
    return bow < 0 ? null : { bow, direction: bow % 10 < 9 && ships[bow + 1] === id ? 'across' : 'down' };
}
export const sunk = (f, id) => id >= 0 && f.ships.every((s, i) => s !== id || f.shots[i]);
export const remaining = (f) => sizes.filter((_, id) => !sunk(f, id)).length;
/** One shot at a fleet, or null when the square was tried before or is off the board. */
export function shoot(f, target) {
    if (target < 0 || target >= 100 || f.shots[target])
        return null;
    const hit = { ...f, shots: f.shots.slice(), last: target };
    hit.shots[target] = true;
    return hit;
}
/** What the player who fires may know: each square is null until it is fired at, then 'miss', 'hit', or the number of the ship once all of it is hit. A hit does not say which ship it was. */
export const seenBy = (f) => f.shots.map((shot, i) => !shot ? null : f.ships[i] < 0 ? 'miss' : sunk(f, f.ships[i]) ? f.ships[i] : 'hit');
