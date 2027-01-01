// The one list of Games that support private two-player Matches. Creating,
// moving, rematches, guest re-invitation, push and Friends all read it.
//
// The six original Games keep their own stored fields and rules in matches.mjs.
// Every later Game is one entry here with these functions, and nothing else in
// shared code. See "Add a two-player game" in server/README.md.
//
//   create(random)                     first state, dealt once both seats are filled
//   valid(action)                      shape check; false answers 400
//   play(state, seat, action, random)  next state, or null for 409
//   toAct(state)                       seats that can act now: [1], [2] or [1, 2]
//   outcome(state)                     null, 1, 2 or 'draw'
//   view(state, seat, ended)           the only fields that seat may see
//
// A Game with several rounds keeps the current number in `state.round` and
// continues with the action {kind: 'next', round}.
const original = Object.freeze({});
export const games = new Map([
  'tic-tac-toe', 'connect-four', 'reversi', 'hangman', 'rock-paper-scissors', 'word-tiles',
].map(game => [game, original]));

export const isOriginal = game => games.get(game) === original;
// The rules of a later Game, or undefined for an original or unknown one.
export const rulesFor = game => isOriginal(game) ? undefined : games.get(game);

// True when a value is a plain object with exactly these keys, for use in valid().
export function hasExactly(value, ...keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
