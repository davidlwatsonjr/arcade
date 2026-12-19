export const dailyProgressKey = 'arcade:daily-progress:v1';
export type DailyStatus = 1 | 2 | 3; // Started, attempted, solved.
export type DailyProgress = Record<string, string>;
export const utcDate = (now = new Date()) => now.toISOString().slice(0, 10);
export const dailyEntry = (date: string, status: DailyStatus) => date + ':' + status;

function validEntry(value: unknown): string {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}:[123]$/.test(value) ? value : '';
}

// Keep only the latest date per variant. Within a day, solved wins over
// attempted/started, including concurrent or stale cross-device writes.
export function mergeDailyProgress(left: unknown, right: unknown): DailyProgress {
  const a = left && typeof left === 'object' && !Array.isArray(left) ? left as DailyProgress : {};
  const b = right && typeof right === 'object' && !Array.isArray(right) ? right as DailyProgress : {};
  const result: DailyProgress = {};
  for (const key of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
    const entry = [validEntry(a[key]), validEntry(b[key])].sort().at(-1);
    if (entry) result[key] = entry;
  }
  return result;
}

export function dailyStatus(progress: DailyProgress, variant: string, date: string): DailyStatus | 0 {
  const entry = validEntry(progress[variant]);
  return entry.startsWith(date + ':') ? Number(entry.slice(-1)) as DailyStatus : 0;
}
