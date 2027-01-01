/** The seat that has won a game to `target` once a round is over, or null while it goes on.
 * Only an older save can hold a tie at the top, and then another round decides. */
export function targetWinner(scores: readonly number[], target: number): number | null {
  const high = Math.max(...scores);
  return high >= target && scores.indexOf(high) === scores.lastIndexOf(high) ? scores.indexOf(high) : null;
}
