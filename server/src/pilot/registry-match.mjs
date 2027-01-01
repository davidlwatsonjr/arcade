import { randomInt } from 'node:crypto';
import { rulesFor } from './games.mjs';

// Everything a Match of a registered Game stores and returns. The whole game
// state is one JSON string in `gameState`, which never leaves the server.
export const secureRandom = () => randomInt(0, 2 ** 32) / 2 ** 32;

// Named one by one, so a field added later stays private after an API rollback.
const publicFields = ['id', 'game', 'names', 'turn', 'outcome', 'finishReason', 'revision', 'created', 'updated', 'invitationExpires'];
export const publicMatch = match =>
  Object.fromEntries(publicFields.filter(key => match[key] !== undefined).map(key => [key, match[key]]));

const ready = match => match.seats.length === 2 && match.seats.every(Boolean) && !match.replacement;
export const canAct = (match, seat) => Boolean(rulesFor(match.game) && match.gameState) && match.outcome === null &&
  ready(match) && (match.turn === 0 || match.turn === seat);

export function gameView(match, seat) {
  const rules = rulesFor(match.game);
  if (!rules || !match.gameState) return {};
  return { gameView: rules.view(JSON.parse(match.gameState), seat, match.outcome !== null) };
}

// `revision` is the one this state will be saved under.
function save(match, rules, state, revision) {
  match.gameState = JSON.stringify(state);
  match.outcome = rules.outcome(state);
  if (match.outcome !== null) {
    match.finishReason = 'played';
    delete match.bothActing;
    return [];
  }
  const acting = rules.toAct(state);
  match.turn = acting.length === 2 ? 0 : acting[0];
  return acting;
}

// Deals once both seats are filled, in the same write that fills them.
export function deal(match, revision) {
  const rules = rulesFor(match.game);
  if (!rules) return;
  const acting = save(match, rules, rules.create(secureRandom), revision);
  if (acting.length === 2) match.bothActing = { since: revision, acted: null };
}

export const validAction = (match, action) => action !== null && typeof action === 'object' &&
  !Array.isArray(action) && rulesFor(match.game).valid(action) === true;

// Both players may ask for the next round. The second request changes nothing.
export const alreadyContinued = (match, action) => action.kind === 'next' && Boolean(match.gameState) &&
  action.round < JSON.parse(match.gameState).round;

// While both can act, one player's action must not make the other's out of date.
export const actsFromEarlierRevision = (match, seat, revision) => Boolean(match.bothActing) &&
  match.bothActing.acted !== seat && Number.isInteger(revision) &&
  revision >= match.bothActing.since && revision <= match.revision;

// Applies one action. Returns null when it is refused, or else whether the
// opponent needs to know: they can act now, or the Match ended.
export function playAction(match, seat, action) {
  const rules = rulesFor(match.game), state = JSON.parse(match.gameState);
  if (!rules.toAct(state).includes(seat)) return null;
  const next = rules.play(state, seat, action, secureRandom);
  if (!next) return null;
  const revision = match.revision + 1, other = 3 - seat;
  const acting = save(match, rules, next, revision);
  if (match.outcome !== null) return { notify: true };
  // A phase lasts until both have acted or a new round starts.
  const waiting = match.bothActing && action.kind !== 'next' && match.bothActing.acted !== other && acting.includes(other);
  if (waiting) match.bothActing = { ...match.bothActing, acted: seat };
  else if (acting.length === 2) match.bothActing = { since: revision, acted: null };
  else delete match.bothActing;
  return { notify: acting.includes(other) };
}
