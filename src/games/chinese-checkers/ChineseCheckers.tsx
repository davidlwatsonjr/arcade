import {useEffect, useRef, useState} from 'react';
import {computerDelay} from '../../accessibility/preferences';
import {GameAction, Thinking} from '../../components/GameFeedback';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {usePersistentState} from '../../hooks/usePersistentState';
import {LearningTip} from '../../learning/Learning';
import {byKey, computerMove, goalOf, home, isStep, move, place, reason, routes, spots, start, statusText, type State} from './engine';
import './style.css';

const at = (hole: string): [number, number] => {
  const {x, y, z} = byKey.get(hole)!;
  return [(y - z) * 12.125, x * 21];
};
const line = (path: string[]) => path.map(hole => at(hole).join()).join(' ');
const yourGoal = new Set(goalOf(0)), theirGoal = new Set(goalOf(1));

function tip(s: State, selected: string | undefined, open: number) {
  if (s.winner !== null) return 'Start again to practice longer jump chains.';
  if (s.turn) return null;
  if (!selected) return 'Select a checker near the front of your group. Look for jumps toward your goal, and do not leave checkers behind: the computer can win by filling the holes around them.';
  return open ? 'Choose a marked hole. A chain of jumps can move you farther toward your goal than a step.' : 'Select another checker; this one has nowhere to go.';
}

export function ChineseCheckers({onBack: _}: {onBack: () => void}) {
  const [s, set] = usePersistentState<State>('arcade:chinese-checkers:v1', start);
  const [selected, setSelected] = useState<string>();
  const [tapped, setTapped] = useState<string>();
  const [aim, setAim] = useState<string>();
  const [zoomed, setZoomed] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  // The keyboard starts at the front of your own triangle.
  const focus = useBoardFocus(spots.findIndex(({key}) => theirGoal.has(key)));
  const over = s.winner !== null, yours = !s.turn && !over;
  const ways = yours && selected ? routes(s, selected) : new Map<string, string[]>();

  useEffect(() => {
    if (s.turn !== 1 || over) return;
    const timer = setTimeout(() => set(computerMove), computerDelay(380));
    return () => clearTimeout(timer);
  }, [s, set]);
  useEffect(() => {setSelected(undefined); setTapped(undefined); setAim(undefined);}, [s]);
  useEffect(() => {
    // Zooming in, or starting again while zoomed, shows the selected checker or your front row.
    const box = view.current, hole = box?.querySelector(`[data-hole="${selected ?? s.pieces[0][0]}"]`)?.getBoundingClientRect();
    if (!zoomed || !box || !hole) return;
    const frame = box.getBoundingClientRect();
    box.scrollBy({left: hole.x + hole.width / 2 - frame.x - frame.width / 2, top: hole.y + hole.height / 2 - frame.y - frame.height / 2, behavior: 'instant'});
  }, [zoomed, s.moves === 0]);

  function choose(hole: string) {
    if (!yours) return;
    if (selected && ways.has(hole)) return set(old => old === s ? move(old, selected, hole) : old);
    const own = s.pieces[0].includes(hole), movable = own && routes(s, hole).size > 0;
    setAim(undefined);
    if (movable) {setSelected(hole === selected ? undefined : hole); setTapped(undefined);}
    else {if (own) setSelected(undefined); setTapped(hole);}
  }
  const title = s.winner === 0 ? 'You win!' : 'Computer wins', path = aim && ways.get(aim) || s.last?.path;

  return <main className={'arc-game arc-wide cc-game' + (over ? ' over' : '')}><LearningTip tip={() => tip(s, selected, ways.size)} />
    {s.turn === 1 && !over && <span aria-hidden="true"><Thinking /></span>}
    <div className="cc-bar">
      <span>Home: You <b>{home(s, 0)}</b> · Computer <b>{home(s, 1)}</b> of 10</span>
      <button type="button" className="arc-secondary" aria-pressed={zoomed} onClick={() => setZoomed(!zoomed)}>Zoom in</button>
    </div>
    <div className={'cc-board' + (zoomed ? ' zoomed' : '')} ref={view}>
      <div ref={focus.board}><svg viewBox="-158 -181 316 362" role="group" aria-label="Chinese Checkers board">
        <g aria-hidden="true">
          <path className="cc-goal yours" d="M0-187 60-83H-60Z" /><path className="cc-goal theirs" d="M0 187 60 83H-60Z" />
          <text x="-58" y="-140" textAnchor="middle">Your goal</text><text x="-68" y="140" textAnchor="middle">Computer’s</text><text x="-68" y="153" textAnchor="middle">goal</text>
        </g>
        {spots.map(({key: hole}, i) => {
          const [x, y] = at(hole), own = s.pieces[0].includes(hole), theirs = s.pieces[1].includes(hole), way = ways.get(hole);
          const step = way && isStep(way), last = s.last?.path.at(-1) === hole, from = s.last?.path[0] === hole;
          const name = [`${own ? 'Your checker' : theirs ? 'Computer checker' : 'Empty'}, ${place(hole)}`,
            yourGoal.has(hole) && 'your goal', theirGoal.has(hole) && 'computer’s goal', hole === selected && 'selected',
            way && `legal destination by ${step ? 'step' : way.length > 2 ? `${way.length - 1} jumps` : 'jump'}`, last && 'last move', from && 'last move started here'].filter(Boolean).join(', ');
          return <g key={hole} role="button" data-hole={hole} data-way={way && (step ? 'step' : 'jump')} aria-label={name} {...focus.square(i)}
            className={[own ? 'own' : theirs ? 'theirs' : '', hole === selected && 'selected', last && 'last', from && 'from'].filter(Boolean).join(' ')}
            onFocus={() => {focus.setActive(i); setAim(way && hole);}} onBlur={() => setAim(undefined)} onPointerEnter={() => setAim(way && hole)} onPointerLeave={() => setAim(undefined)}
            onClick={() => choose(hole)} onKeyDown={event => {if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); if (!event.repeat) choose(hole);}}}>
            {/* Neighboring targets touch, so a tap between holes still counts. */}
            <circle className="cc-target" cx={x} cy={y} r="12.1" /><circle className="cc-hole" cx={x} cy={y} r="10.2" />
            {own || theirs ? <text x={x} y={y + 3.5} textAnchor="middle" aria-hidden="true">{own ? '●' : '×'}</text>
              : way && (step ? <circle className="cc-mark" cx={x} cy={y} r="3.4" /> : <path className="cc-mark" d={`M${x} ${y - 6.5}l6.5 6.5-6.5 6.5-6.5-6.5Z`} />)}
          </g>;
        })}
        {path && <polyline aria-hidden="true" className={'cc-path' + (aim ? ' aim' : '')} points={line(path)} />}
      </svg></div>
    </div>
    <div className="arc-message" aria-live={over ? 'off' : 'polite'}>{statusText(s, {selected, tapped})}</div>
    <GameAction inProgress={s.moves > 0} result={over && title} victory={s.winner === 0} detail={over ? reason(s) : undefined} className="play arc-action"
      onClick={() => {set(old => ({...start(), record: old.record})); focus.restart();}}>New game</GameAction>
    <div className="arc-score">Your wins {s.record[0]} · Computer wins {s.record[1]} · Moves {s.moves}</div>
  </main>;
}
