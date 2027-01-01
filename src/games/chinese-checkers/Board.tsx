import {useEffect, useRef, useState} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import {bot, byKey, goalOf, home, isStep, place, routes, spots, type Rival, type Rules} from './engine';
import './style.css';

const at = (hole: string): [number, number] => {
  const {x, y, z} = byKey.get(hole)!;
  return [(y - z) * 12.125, x * 21];
};
const line = (path: string[]) => path.map(hole => at(hole).join()).join(' ');
const yourGoal = new Set(goalOf(0)), theirGoal = new Set(goalOf(1));

/** The keyboard starts at the front of your own triangle. */
export const firstHole = spots.findIndex(({key}) => theirGoal.has(key));

/** What the player has selected or tapped. `s` must stay the same object until the position changes. */
export function useSelection(s: Rules, yours: boolean, play: (from: string, to: string) => void) {
  const [selected, setSelected] = useState<string>();
  const [tapped, setTapped] = useState<string>();
  const ways = yours && selected ? routes(s, selected) : new Map<string, string[]>();
  useEffect(() => {setSelected(undefined); setTapped(undefined);}, [s]);

  function choose(hole: string) {
    if (!yours) return;
    if (selected && ways.has(hole)) return play(selected, hole);
    const own = s.pieces[0].includes(hole), movable = own && routes(s, hole).size > 0;
    if (movable) {setSelected(hole === selected ? undefined : hole); setTapped(undefined);}
    else {if (own) setSelected(undefined); setTapped(hole);}
  }
  return {selected, tapped, ways, choose};
}

/** The star with side 0 at the bottom, and the count of checkers that are home. */
export function Board({s, focus, selection: {selected, ways, choose}, rival = bot}: {
  s: Rules; focus: ReturnType<typeof useBoardFocus>; selection: ReturnType<typeof useSelection>; rival?: Rival;
}) {
  const [aimed, setAim] = useState<string>();
  const [zoomed, setZoomed] = useState(false);
  const view = useRef<HTMLDivElement>(null);
  const aim = aimed && ways.get(aimed), path = aim || s.last?.path;

  useEffect(() => setAim(undefined), [s]);
  useEffect(() => {
    // Zooming in, or starting again while zoomed, shows the selected checker or your front row.
    const box = view.current, hole = box?.querySelector(`[data-hole="${selected ?? s.pieces[0][0]}"]`)?.getBoundingClientRect();
    if (!zoomed || !box || !hole) return;
    const frame = box.getBoundingClientRect();
    box.scrollBy({left: hole.x + hole.width / 2 - frame.x - frame.width / 2, top: hole.y + hole.height / 2 - frame.y - frame.height / 2, behavior: 'instant'});
  }, [zoomed, s.moves === 0]);

  return <>
    <div className="cc-bar">
      <span>Home: You <b>{home(s, 0)}</b> · <i className="cc-rival">{rival.short}</i> <b>{home(s, 1)}</b> of 10</span>
      <button type="button" className="arc-secondary" aria-pressed={zoomed} onClick={() => setZoomed(!zoomed)}>Zoom in</button>
    </div>
    <div className={'cc-board' + (zoomed ? ' zoomed' : '')} ref={view}>
      <div ref={focus.board}><svg viewBox="-158 -181 316 362" role="group" aria-label="Chinese Checkers board">
        <g aria-hidden="true">
          <path className="cc-goal yours" d="M0-187 60-83H-60Z" /><path className="cc-goal theirs" d="M0 187 60 83H-60Z" />
          <text x="-58" y="-140" textAnchor="middle">Your goal</text><text x="-68" y="140" textAnchor="middle">{rival.label}</text><text x="-68" y="153" textAnchor="middle">goal</text>
        </g>
        {spots.map(({key: hole}, i) => {
          const [x, y] = at(hole), own = s.pieces[0].includes(hole), theirs = s.pieces[1].includes(hole), way = ways.get(hole);
          const step = way && isStep(way), last = s.last?.path.at(-1) === hole, from = s.last?.path[0] === hole;
          const name = [`${own ? 'Your checker' : theirs ? rival.checker : 'Empty'}, ${place(hole)}`,
            yourGoal.has(hole) && 'your goal', theirGoal.has(hole) && rival.goal, hole === selected && 'selected',
            way && `legal destination by ${step ? 'step' : way.length > 2 ? `${way.length - 1} jumps` : 'jump'}`, last && 'last move', from && 'last move started here'].filter(Boolean).join(', ');
          return <g key={hole} role="button" data-hole={hole} data-way={way && (step ? 'step' : 'jump')} aria-label={name} {...focus.square(i)}
            className={[own ? 'own' : theirs ? 'theirs' : '', hole === selected && 'selected', last && 'last', from && 'from'].filter(Boolean).join(' ')}
            onFocus={() => {focus.setActive(i); setAim(way && hole);}} onBlur={() => setAim(undefined)} onPointerEnter={() => setAim(way && hole)} onPointerLeave={() => setAim(undefined)}
            onClick={() => {setAim(undefined); choose(hole);}} onKeyDown={event => {if (event.key === 'Enter' || event.key === ' ') {event.preventDefault(); if (!event.repeat) choose(hole);}}}>
            {/* Neighboring targets touch, so a tap between holes still counts. */}
            <circle className="cc-target" cx={x} cy={y} r="12.1" /><circle className="cc-hole" cx={x} cy={y} r="10.2" />
            {own || theirs ? <text x={x} y={y + 3.5} textAnchor="middle" aria-hidden="true">{own ? '●' : '×'}</text>
              : way && (step ? <circle className="cc-mark" cx={x} cy={y} r="3.4" /> : <path className="cc-mark" d={`M${x} ${y - 6.5}l6.5 6.5-6.5 6.5-6.5-6.5Z`} />)}
          </g>;
        })}
        {path && <polyline aria-hidden="true" className={'cc-path' + (aim ? ' aim' : '')} points={line(path)} />}
      </svg></div>
    </div>
  </>;
}
