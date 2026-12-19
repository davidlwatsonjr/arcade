import { useContext, useEffect, useState } from 'react';
import { SaveBlocked, SaveProfilePending } from '../cloud/local';
import { SoloAction } from '../components/GameFeedback';
import { useProfileState } from '../hooks/useProfileState';
import { dailyEntry, dailyProgressKey, dailyStatus, mergeDailyProgress, utcDate, type DailyProgress, type DailyStatus } from './progress';

function useUtcDate() {
  const [date, setDate] = useState(utcDate);
  useEffect(() => {
    let timeout: ReturnType<typeof setTimeout>;
    const update = () => {
      clearTimeout(timeout);
      const now = new Date();
      setDate(utcDate(now));
      const midnight = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1);
      timeout = setTimeout(update, Math.max(1, midnight - now.getTime() + 50));
    };
    update();
    window.addEventListener('focus', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      clearTimeout(timeout);
      window.removeEventListener('focus', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, []);
  return date;
}

export function DailyAction({ label, variant, activeDate, status, onClick }: {
  label: string; variant: string; activeDate: string | null; status: DailyStatus; onClick: () => void;
}) {
  const today = useUtcDate();
  const blocked = useContext(SaveBlocked);
  const pending = useContext(SaveProfilePending);
  const [progress, setProgress] = useProfileState<DailyProgress>(dailyProgressKey, {});
  const entry = activeDate ? dailyEntry(activeDate, status) : '';
  useEffect(() => {
    if (!blocked && !pending && entry) setProgress(previous => mergeDailyProgress(previous, { [variant]: entry }));
  }, [blocked, pending, entry, setProgress, variant]);
  const current = dailyStatus(mergeDailyProgress(progress, entry ? { [variant]: entry } : {}), variant, today);
  const labels = ['Not tried', 'Started', 'Attempted', 'Solved'];
  const statusLabel = pending ? 'Checking…' : labels[current];
  return <SoloAction className="daily-action" disabled={pending} aria-busy={pending||undefined} onClick={onClick}>
    <span>{label}</span>{' '}<span className="daily-status" data-daily-status={pending ? undefined : current}>
      {!pending && current === 3 && <span aria-hidden="true">✓ </span>}{statusLabel}
    </span>
  </SoloAction>;
}
