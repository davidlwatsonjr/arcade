import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {diceShown, lastTurn, moveText, options, pipCount, type Move, type State} from './engine';

/** Points run away from you along the top and toward your home along the bottom. */
const points = [...Array.from({length: 12}, (_, i) => 12 + i), ...Array.from({length: 12}, (_, i) => 11 - i)];
const pips = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

/** The count is drawn by the style sheet because the point's name already says it. */
function Discs({count}: {count: number}) {
  const side = count > 0 ? 'human' : 'bot', total = Math.abs(count), shown = Math.min(total, 5);
  return <>{Array.from({length: shown}, (_, i) => <span key={i} className={'bg-disc ' + side} style={{zIndex: i}} data-count={i === shown - 1 && total > 1 ? total : undefined} />)}</>;
}
function Tray({name, counts}: {name: string; counts: [number, number]}) {
  return <div className="bg-tray" role="group" aria-label={`${name}: you ${counts[0]}, computer ${counts[1]}`}><span aria-hidden="true">{name}</span>
    <span aria-hidden="true" className="bg-counts"><span className="bg-disc human">{counts[0]}</span><span className="bg-disc bot">{counts[1]}</span></span></div>;
}

export function Board({s, selected, select, move, focus}: {
  s: State; selected: number | 'bar' | null; select: (from: number | null) => void; move: (m: Move) => void; focus: ReturnType<typeof useBoardFocus>;
}) {
  const legal = s.turn === 0 && s.winner === null ? options(s) : [];
  const targets = legal.filter(m => m.from === selected), last = lastTurn(s)?.moves ?? [];
  // Column 7 is the bar between the halves.
  return <div className="bg-board" role="group" aria-label="Backgammon board">
    <p className="bg-side"><span>Computer · {pipCount(s, 1)} pips</span><span>Computer home<span aria-hidden="true"> →</span></span></p>
    <div className="bg-points" ref={focus.board}>{points.map((point, i) => {
      const count = s.board[point], total = Math.abs(count), canChoose = legal.some(m => m.from === point), target = targets.find(m => m.to === point);
      const to = last.some(m => m.to === point) && count !== 0, from = last.some(m => m.from === point);
      const name = `Point ${point + 1}, ${!count ? 'empty' : count > 0 ? `${total} of your checkers` : `${total} computer checker${total > 1 ? 's' : ''}`}`
        + (to ? ', last move' : from ? ', moved from here' : '')
        + (selected === point ? ', selected' : target ? `, legal destination with the ${target.die}${count < 0 ? ' and a hit' : ''}` : canChoose ? ', can move' : '');
      return <button type="button" key={point} {...focus.square(i)} aria-label={name} aria-disabled={!canChoose && !target || undefined}
        className={['bg-point', i < 12 ? 'top' : 'bottom', i % 2 && 'alternating', selected === point && 'selected', canChoose && 'legal', target && 'target'].filter(Boolean).join(' ')}
        style={{gridColumn: i % 12 + (i % 12 > 5 ? 2 : 1)}} data-to={to || undefined} data-from={from || undefined}
        onClick={() => {if (target) move(target); else if (canChoose) select(selected === point ? null : point);}}>
        <small>{point + 1}</small><Discs count={count} />{target && <b aria-hidden="true">{pips[target.die]}</b>}
      </button>;
    })}</div>
    <div className="bg-middle"><Tray name="Bar" counts={s.bar} />
      <div className="bg-dice" role="img" aria-label={s.rolled ? 'Dice: ' + diceShown(s).map(({die, used}) => die + (used ? ' used' : '')).join(', ') : 'Dice not rolled'}>
        {s.rolled ? diceShown(s).map(({die, used}, i) => <span key={i} className={used ? 'used' : undefined}>{pips[die]}</span>) : <><span className="waiting">?</span><span className="waiting">?</span></>}</div>
      <Tray name="Off" counts={s.off} /></div>
    <p className="bg-side"><span>You · {pipCount(s, 0)} pips</span><span>Your home<span aria-hidden="true"> →</span></span></p>
  </div>;
}

/** The ways to take a checker off from the selected point. */
export const bearOffs = (s: State, selected: number | 'bar' | null) => s.turn === 0 ? options(s).filter(m => m.to === 'off' && m.from === selected) : [];
/** Says where the selected checker can go, and with which die. */
export function choices(s: State, selected: number): string {
  const moves = options(s).filter(m => m.from === selected);
  return `Point ${selected + 1} selected: ` + moves.map(m => `${moveText(m).replace(/^\d+ /, '')} with the ${m.die}`).join(', or ') + '.';
}
