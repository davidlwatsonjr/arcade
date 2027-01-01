import { hasExactly } from '../pilot/action-shape.mjs';
import { fleetOf, put, remaining, seenBy, shoot, sizes, water } from './engine.mjs';

// A Battleship match. Both seats first send {kind: 'place', ships} once, in either order, with the first square and
// direction of each ship in the order of `sizes`. Then seat 1 starts and each turn is {kind: 'fire', cell}.
const square = value => Number.isInteger(value) && value >= 0 && value < 100;
const site = value => hasExactly(value, 'bow', 'direction') && square(value.bow) && ['across', 'down'].includes(value.direction);
const placing = ({ fleets }) => fleets.includes(null);
const outcome = ({ winner }) => winner;
const replaced = (pair, index, value) => pair.map((item, i) => i === index ? value : item);

export const battleship = {
  create: () => ({ fleets: [null, null], turn: 1, winner: null }),
  valid: action => hasExactly(action, 'kind', 'ships') && action.kind === 'place' && Array.isArray(action.ships) &&
      action.ships.length === sizes.length && action.ships.every(site) ||
    hasExactly(action, 'kind', 'cell') && action.kind === 'fire' && square(action.cell),
  play(state, seat, action) {
    if (placing(state)) {
      if (action.kind !== 'place' || state.fleets[seat - 1]) return null;
      const ships = action.ships.reduce((layout, { bow, direction }, id) => layout && put(layout, id, bow, direction), water());
      return ships && { ...state, fleets: replaced(state.fleets, seat - 1, fleetOf(ships)) };
    }
    const hit = action.kind === 'fire' && shoot(state.fleets[2 - seat], action.cell);
    if (!hit) return null;
    const won = remaining(hit) === 0;
    return { fleets: replaced(state.fleets, 2 - seat, hit), turn: won ? seat : 3 - seat, winner: won ? seat : null };
  },
  toAct: state => placing(state) ? [1, 2].filter(seat => !state.fleets[seat - 1]) : [state.turn],
  outcome,
  // Once the match is over, after a resignation too, `ships` shows the other fleet if it was placed.
  view(state, seat, ended) {
    const [own, other] = [state.fleets[seat - 1], state.fleets[2 - seat]];
    return { turn: state.turn, result: outcome(state), ready: state.fleets.map(Boolean), own,
      enemy: other && { squares: seenBy(other), last: other.last ?? null, ...(ended ? { ships: other.ships } : {}) } };
  },
};
