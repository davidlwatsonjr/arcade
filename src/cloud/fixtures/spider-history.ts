import { fresh, move, deal } from '../../games/spider/engine.ts';

// Deterministic, legal moves; retain the engine's maximum undo history.
export function spiderHistory(turns = 150) {
  let state = fresh(1, 0, () => 0.5);
  for (let step = 0; step < turns; step++) {
    let next = state;
    search: for (let from = 0; from < 10; from++)
      for (let to = 0; to < 10; to++)
        for (let offset = 0; offset < state.tableau[from].length; offset++) {
          next = move(state, from, offset, to);
          if (next !== state) break search;
        }
    if (next === state) next = deal(state);
    if (next === state) throw new Error('Fixture ran out of legal moves');
    state = next;
  }
  return state;
}
