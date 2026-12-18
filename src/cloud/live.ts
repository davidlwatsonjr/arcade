// Moving the clock alone must not turn two open copies of a game into competing saves.
export function onlyClockChanged(key: string, previous: string | null, json: string) {
  if (!previous || (key !== 'arcade:sudoku:v1' && key !== 'arcade:sum-logic:v1' && key !== 'arcade:solitaire:v1' && key !== 'arcade:memory:v1')) return false;
  try {
    const before = JSON.parse(previous), after = JSON.parse(json);
    return before.seconds !== after.seconds &&
      JSON.stringify({...before, seconds: 0}) === JSON.stringify({...after, seconds: 0});
  } catch { return false; }
}

export type LiveStatus = 'checking' | 'saving' | 'current' | 'conflict' | 'retrying';
export const pollMs = 4000;
export const staleMs = 6500;
