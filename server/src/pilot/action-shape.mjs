// Separate from games.mjs, which imports every game: a game importing from there would be a cycle.

// True when a value is a plain object with exactly these keys, for use in valid().
export function hasExactly(value, ...keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
}
