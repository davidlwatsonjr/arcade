import {useEffect} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {bank, best, computer, describe, diceCount, keep, lostRoll, resultDetail, roll, selectedPoints, start, toggle, unscored, type State} from './engine';
import './style.css';

const pips = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

function tip(s: State) {
  if (s.winner !== null) return 'Start again and practice banking before risking another roll.';
  if (s.turn) return null;
  if (s.phase === 'roll') return s.unbanked ? `Bank ${s.unbanked} points to keep them, or roll again and risk losing this turn’s points.` : 'Roll your dice to find a scoring combination.';
  if (selectedPoints(s)) return `Keep the selected dice for ${selectedPoints(s)} points, then decide whether to bank or roll again.`;
  const dice = best(s.dice);
  return `Select dice ${dice.map(i => i + 1).join(', ')} for ${selectedPoints({...s, selected: dice})} points. Only scoring combinations may be kept.`;
}

export function Farkle({onBack}: {onBack: () => void}) {
  const [s, set] = usePersistentState<State>('arcade:farkle:v1', start);
  // A new match starts on the Roll button, the second action.
  const focus = useBoardFocus(1);
  const over = s.winner !== null, thinking = s.turn === 1 && !over, human = s.turn === 0 && !over;
  const lost = lostRoll(s), choosing = s.phase === 'choose', earned = selectedPoints(s), problem = unscored(s);
  useEffect(() => {
    if (!thinking) return;
    // Leave time to read the roll that lost your points.
    const timer = setTimeout(() => set(x => computer(x)), computerDelay(lost ? 1800 : 440));
    return () => clearTimeout(timer);
  }, [s, set]);
  const dice = lost?.dice ?? s.dice, free = lost ? lost.dice.length : 6 - s.kept;
  const side = lost?.side ?? s.turn, title = s.winner === 0 ? 'You win!' : 'Computer wins';
  // A button that cannot be used yet keeps its place and focus, so a second tap never reaches a different action.
  const action = (label: string, ready: boolean, act: (s: State) => State, primary: boolean) =>
    <button type="button" className={ready && primary ? 'play' : undefined} aria-disabled={!ready || undefined} onClick={() => {if (ready) set(act);}}>{label}</button>;
  return <main className="arc-game farkle-game"><LearningTip tip={() => tip(s)} />
    {thinking && <span aria-hidden="true"><Thinking /></span>}
    <div className="fk-points" role="group" aria-label="Points">
      <div>{side ? 'Computer banked' : 'You banked'} <b>{s.score[side]}</b></div>
      <div className={lost ? 'lost' : undefined}>{lost ? 'Lost' : 'This turn'} <b>{lost ? lost.points : s.unbanked}</b></div>
      <div>Selected <b>{human && choosing ? earned : 0}</b></div>
    </div>
    <div className="ex-dice dice-tray" role="group" aria-label={lost ? 'Losing roll' : 'Dice'}>
      {dice.map((n, i) => {
        const chosen = s.selected.includes(i), bad = problem?.dice.includes(i), waits = bad && problem?.fixable;
        const name = `Die ${i + 1}, value ${n}`;
        return lost ? <span key={i} role="img" className="lost" aria-label={name}>{pips[n]}<small>✕</small></span>
          : <button type="button" key={i} aria-label={name + (waits ? ', needs more dice' : bad ? ', does not score' : '')} aria-pressed={chosen} className={waits ? 'chosen waits' : bad ? 'chosen bad' : chosen ? 'chosen' : ''}
            disabled={!human} onClick={() => set(x => toggle(x, i))}>{pips[n]}{chosen && <small aria-hidden="true">{waits ? '+' : bad ? '✕' : '✓'}</small>}</button>;
      })}
      {Array.from({length: 6 - dice.length}, (_, i) => {
        const kept = dice.length + i >= free;
        return <span aria-hidden="true" key={dice.length + i} className={kept ? 'kept' : undefined}>{kept ? lost ? '' : 'Kept' : '?'}</span>;
      })}
    </div>
    {!over && <div ref={focus.board} className="ex-actions">
      {action(human && earned ? `Keep ${earned} points` : 'Keep dice', human && earned > 0, keep, true)}
      {action(`Roll ${diceCount(human ? 6 - s.kept : 6)}`, human && !choosing, x => roll(x), !s.unbanked)}
      {action(human && s.unbanked ? `Bank ${s.unbanked}` : 'Bank', human && !choosing && s.unbanked > 0, bank, false)}
    </div>}
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>
      {dice.length > 0 && <span className="sr-only">Rolled {dice.join(', ')}. </span>}
      {over ? `${title}${s.winner ? '.' : ''} ${resultDetail(s)}` : describe(s)}</div>
    <GameAction result={over && title} victory={s.winner === 0} detail={over ? resultDetail(s) : undefined}
      inProgress={!over && (s.round > 1 || s.unbanked > 0 || s.dice.length > 0)} className="arc-secondary" onClick={() => {set(start()); focus.restart();}}>New match</GameAction>
    <div className="arc-score game-record">You {s.score[0]} · Computer {s.score[1]}</div>
  </main>;
}
