import { createContext, useContext } from 'react';
import { useProfileState } from '../hooks/useProfileState';
import { overridesKey } from '../cloud/profile';
import type { GameOverrides } from '../settings/GameSettings';
import './learning.css';

export const LearningContext = createContext(false);

export function useLearningMode(slug: string, account?: string | null) {
  const [overrides, setOverrides] = useProfileState<GameOverrides>(overridesKey, {}, account);
  const enabled = overrides[slug]?.learning === true;
  const setEnabled = (learning: boolean) => setOverrides(old => ({
    ...old, [slug]: { ...old[slug], learning },
  }));
  return [enabled, setEnabled] as const;
}

/** The callback is never evaluated during standard play. It must be read-only. */
export function LearningTip({ tip }: { tip: () => string | null }) {
  const enabled = useContext(LearningContext);
  if (!enabled) return null;
  const next = tip();
  return <aside className="learning-tip" aria-label="Learning guidance">
    <span className="learning-kicker">✦ Learning mode</span>
    <p aria-live="polite">{next ?? 'Review the board while you wait for your next turn.'}</p>
  </aside>;
}
