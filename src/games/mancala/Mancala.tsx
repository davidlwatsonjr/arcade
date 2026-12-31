import {useEffect, useLayoutEffect, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {Board} from './Board';
import {computer, describe, lastMove, move, options, path, result, resultDetail, start, type State} from './engine';

function tip(s: State) {
  if (s.winner !== null) return 'Review the stores before starting again.';
  if (s.turn !== 0) return null;
  const legal = options(s), extra = legal.find(pit => s.pits[pit] === 6 - pit);
  return `Choose your pit ${(extra ?? legal[0]) + 1} from the left. ` + (extra === undefined ? 'Sow seeds counterclockwise into the following pits and your store.' : 'Its last seed lands in your store, earning another turn.');
}
const stillMotion = () => document.documentElement.classList.contains('reduce-motion') || matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Shows a new move one seed at a time. Returns null when the board can be shown as it is. */
function useSowing(s: State) {
  const [shown, setShown] = useState(s);
  const [placed, setPlaced] = useState(0);
  const last = lastMove(s);
  const way = last ? path(last.from, last.seeds) : [];
  useLayoutEffect(() => {
    if (s === shown) return;
    // Anything but one move from the shown board, such as a new game or a restored save, appears at once.
    if (!last || stillMotion() || move(shown, last.from).pits.some((seeds, pit) => seeds !== s.pits[pit])) {setShown(s); return;}
    let count = 0;
    setPlaced(0);
    const timer = setInterval(() => {
      if (++count > way.length) setShown(s);
      else setPlaced(count);
    }, Math.min(150, 1500 / way.length));
    return () => clearInterval(timer);
  }, [s, shown]);
  if (s === shown || !last) return null;
  const pits = [...shown.pits];
  pits[last.from] = 0;
  for (const pit of way.slice(0, placed)) pits[pit]++;
  return {pits, falling: placed ? way[placed - 1] : undefined};
}

export function Mancala({onBack}: {onBack: () => void}) {
  const [s, set] = usePersistentState<State>('arcade:mancala:v1', start);
  const focus = useBoardFocus(6);
  const sowing = useSowing(s), over = s.winner !== null && !sowing, thinking = s.turn === 1 && s.winner === null && !sowing;
  useEffect(() => {
    if (!thinking) return;
    const timer = setTimeout(() => set(computer(s)), computerDelay(450));
    return () => clearTimeout(timer);
  }, [s, thinking]);
  const title = result(s);
  return <main className="arc-game"><LearningTip tip={() => sowing ? null : tip(s)} />
    {thinking && <span aria-hidden="true"><Thinking /></span>}
    <Board pits={sowing?.pits ?? s.pits} falling={sowing?.falling} last={sowing ? null : lastMove(s)} focus={focus}
      legal={s.turn === 0 && !sowing ? options(s) : []} play={pit => set(move(s, pit))} />
    <div className="arc-message" aria-live={s.winner !== null ? 'off' : 'polite'}>
      {sowing ? <span aria-hidden="true">Sowing…</span> : over ? `${s.winner === 0 ? title : title + '.'} ${resultDetail(s)}` : describe(s)}</div>
    <GameAction inProgress={s.winner === null && s.pits.some((seeds, pit) => seeds !== start().pits[pit])} result={over && title} detail={over ? resultDetail(s) : undefined}
      victory={s.winner === 0} className="play arc-action" onClick={() => {set(start(s.record)); focus.restart();}}>New game</GameAction>
    <div className="arc-score">Wins {s.record[0]} · Losses {s.record[1]}</div>
  </main>;
}
