import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {diceCount, type unscored} from './engine';
import './style.css';

const pips = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

/** Six places: the dice of this roll, and those not rolled yet or already kept. A losing roll cannot be selected. */
export function DiceTray({label, dice, kept, lost, selected, problem, disabled, locked, toggle}: {
  label: string; dice: readonly number[]; kept: number; lost: boolean; selected: readonly number[];
  problem: ReturnType<typeof unscored>; disabled: boolean;
  /** Your dice, while they cannot be used. They keep their focus. */
  locked?: boolean;
  toggle: (die: number) => void;
}) {
  const free = lost ? dice.length : 6 - kept;
  return <div className="ex-dice dice-tray" role="group" aria-label={label}>
    {dice.map((n, i) => {
      const chosen = selected.includes(i), bad = problem?.dice.includes(i), waits = bad && problem?.fixable;
      const name = `Die ${i + 1}, value ${n}`;
      return lost ? <span key={i} role="img" className="lost" aria-label={name}>{pips[n]}<small>✕</small></span>
        : <button type="button" key={i} aria-label={name + (waits ? ', needs more dice' : bad ? ', does not score' : '')} aria-pressed={chosen} className={waits ? 'chosen waits' : bad ? 'chosen bad' : chosen ? 'chosen' : ''}
          disabled={disabled} aria-disabled={locked || undefined} onClick={() => {if (!locked) toggle(i);}}>{pips[n]}{chosen && <small aria-hidden="true">{waits ? '+' : bad ? '✕' : '✓'}</small>}</button>;
    })}
    {Array.from({length: 6 - dice.length}, (_, i) => {
      const used = dice.length + i >= free;
      return <span aria-hidden="true" key={dice.length + i} className={used ? 'kept' : undefined}>{used ? lost ? '' : 'Kept' : '?'}</span>;
    })}
  </div>;
}

/** Keep, Roll and Bank. A button that cannot be used yet keeps its place and focus, so a second tap never reaches a different action. */
export function Actions({focus, yours, ready, choosing, earned, kept, unbanked, keep, roll, bank}: {
  focus: ReturnType<typeof useBoardFocus>;
  /** Your turn, and whether you can act in it now. */
  yours: boolean; ready: boolean;
  choosing: boolean; earned: number; kept: number; unbanked: number;
  keep: () => void; roll: () => void; bank: () => void;
}) {
  const action = (label: string, can: boolean, act: () => void, primary: boolean, first = false) =>
    <button type="button" tabIndex={first ? 0 : undefined} className={can && primary ? 'play' : undefined} aria-disabled={!can || undefined} onClick={() => {if (can) act();}}>{label}</button>;
  return <div ref={focus.board} className="ex-actions">
    {action(yours && earned ? `Keep ${earned} points` : 'Keep dice', ready && earned > 0, keep, true)}
    {action(`Roll ${diceCount(yours ? 6 - kept : 6)}`, ready && !choosing, roll, !unbanked, true)}
    {action(yours && unbanked ? `Bank ${unbanked}` : 'Bank', ready && !choosing && unbanked > 0, bank, false)}
  </div>;
}
