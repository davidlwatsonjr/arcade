import {useEffect} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {Board, firstHole, useSelection} from './Board';
import {computerMove, move, reason, start, statusText, type State} from './engine';

function tip(s: State, selected: string | undefined, open: number) {
  if (s.winner !== null) return 'Start again to practice longer jump chains.';
  if (s.turn) return null;
  if (!selected) return 'Select a checker near the front of your group. Look for jumps toward your goal, and do not leave checkers behind: the computer can win by filling the holes around them.';
  return open ? 'Choose a marked hole. A chain of jumps can move you farther toward your goal than a step.' : 'Select another checker; this one has nowhere to go.';
}

export function ChineseCheckers({onBack: _}: {onBack: () => void}) {
  const [s, set] = usePersistentState<State>('arcade:chinese-checkers:v1', start);
  const focus = useBoardFocus(firstHole);
  const over = s.winner !== null, yours = !s.turn && !over;
  const selection = useSelection(s, yours, (from, to) => set(old => old === s ? move(old, from, to) : old)), {selected, tapped, ways} = selection;

  useEffect(() => {
    if (s.turn !== 1 || over) return;
    const timer = setTimeout(() => set(computerMove), computerDelay(380));
    return () => clearTimeout(timer);
  }, [s, set]);
  const title = s.winner === 0 ? 'You win!' : 'Computer wins';

  return <main className={'arc-game arc-wide cc-game' + (over ? ' over' : '')}><LearningTip tip={() => tip(s, selected, ways.size)} />
    {s.turn === 1 && !over && <span aria-hidden="true"><Thinking /></span>}
    <Board s={s} focus={focus} selection={selection} />
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{statusText(s, {selected, tapped})}</div>
    <GameAction inProgress={s.moves > 0} result={over && title} victory={s.winner === 0} detail={over ? reason(s) : undefined} className="play arc-action"
      onClick={() => {set(old => ({...start(), record: old.record})); focus.restart();}}>New game</GameAction>
    <div className="arc-score">Your wins {s.record[0]} · Computer wins {s.record[1]} · Moves {s.moves}</div>
  </main>;
}
