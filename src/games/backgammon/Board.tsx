import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {bot, canUndo, diceShown, lastTurn, moveText, pipCount, type Move, type Rival, type State} from './engine';

/** Points run away from you along the top and toward your home along the bottom. */
const points = [...Array.from({length: 12}, (_, i) => 12 + i), ...Array.from({length: 12}, (_, i) => 11 - i)];
const pips = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

/** The count is drawn by the style sheet because the point's name already says it. */
function Discs({count}: {count: number}) {
  const side = count > 0 ? 'human' : 'bot', total = Math.abs(count), shown = Math.min(total, 5);
  return <>{Array.from({length: shown}, (_, i) => <span key={i} className={'bg-disc ' + side} style={{zIndex: i}} data-count={i === shown - 1 && total > 1 ? total : undefined} />)}</>;
}
function Tray({name, counts, rival}: {name: string; counts: [number, number]; rival: Rival}) {
  return <div className="bg-tray" role="group" aria-label={`${name}: you ${counts[0]}, ${rival.inText.replace(/^the /, '')} ${counts[1]}`}><span aria-hidden="true">{name}</span>
    <span aria-hidden="true" className="bg-counts"><span className="bg-disc human">{counts[0]}</span><span className="bg-disc bot">{counts[1]}</span></span></div>;
}

export function Board({s, legal, selected, select, move, focus, rival = bot}: {
  s: State; rival?: Rival; legal: Move[]; selected: number | 'bar' | null; select: (from: number | null) => void; move: (m: Move) => void; focus: ReturnType<typeof useBoardFocus>;
}) {
  const targets = legal.filter(m => m.from === selected), last = lastTurn(s)?.moves ?? [];
  // Column 7 is the bar between the halves.
  return <div className="bg-board" role="group" aria-label="Backgammon board">
    <p className="bg-side"><span><span>{rival.name}</span> · {pipCount(s, 1)} pips</span><span>{rival.home} home<span aria-hidden="true"> →</span></span></p>
    <div className="bg-points" ref={focus.board}>{points.map((point, i) => {
      const count = s.board[point], total = Math.abs(count), canChoose = legal.some(m => m.from === point), target = targets.find(m => m.to === point);
      const to = last.some(m => m.to === point) && count !== 0, from = last.some(m => m.from === point);
      const name = `Point ${point + 1}, ${!count ? 'empty' : count > 0 ? `${total} of your checkers` : rival === bot ? `${total} computer checker${total > 1 ? 's' : ''}` : `${total} of ${rival.its} checkers`}`
        + (to ? ', last move' : from ? ', moved from here' : '')
        + (selected === point ? ', selected' : target ? `, legal destination with the ${target.die}${count < 0 ? ' and a hit' : ''}` : canChoose ? ', can move' : '');
      return <button type="button" key={point} {...focus.square(i)} aria-label={name} aria-disabled={!canChoose && !target || undefined}
        className={['bg-point', i < 12 ? 'top' : 'bottom', i % 2 && 'alternating', selected === point && 'selected', canChoose && 'legal', target && 'target'].filter(Boolean).join(' ')}
        style={{gridColumn: i % 12 + (i % 12 > 5 ? 2 : 1)}} data-to={to || undefined} data-from={from || undefined}
        onClick={() => {if (target) move(target); else if (canChoose) select(selected === point ? null : point);}}>
        <small>{point + 1}</small><Discs count={count} />{target && <b aria-hidden="true">{pips[target.die]}</b>}
      </button>;
    })}</div>
    <div className="bg-middle"><Tray name="Bar" counts={s.bar} rival={rival} />
      <div className="bg-dice" role="img" aria-label={s.rolled ? 'Dice: ' + diceShown(s).map(({die, used}) => die + (used ? ' used' : '')).join(', ') : 'Dice not rolled'}>
        {s.rolled ? diceShown(s).map(({die, used}, i) => <span key={i} className={used ? 'used' : undefined}>{pips[die]}</span>) : <><span className="waiting">?</span><span className="waiting">?</span></>}</div>
      <Tray name="Off" counts={s.off} rival={rival} /></div>
    <p className="bg-side"><span>You · {pipCount(s, 0)} pips</span><span>Your home<span aria-hidden="true"> →</span></span></p>
  </div>;
}

/** Roll or Bear off, End turn and Undo. Each action keeps its place, so a second tap never reaches a different one. */
export function Actions({s, actions, ready, legal, selected, move, roll, end, undo}: {
  s: State; actions: ReturnType<typeof useBoardFocus>;
  /** You can act now. */
  ready: boolean; legal: Move[]; selected: number | 'bar' | null; move: (m: Move) => void; roll: () => void; end: () => void; undo: () => void;
}) {
  const off = legal.filter(m => m.to === 'off' && m.from === selected);
  const action = (label: string, can: boolean, press: () => void, primary = true) =>
    <button type="button" className={can && primary ? 'play' : undefined} aria-disabled={!can || undefined} onClick={() => {if (can) press();}}>{label}</button>;
  return <div className="ex-actions" ref={actions.board}>
    <div>{off.length ? action(`Bear off with ${off[0].die}`, true, () => move(off[0])) : action('Roll dice', ready && !s.rolled, roll)}
      {off.slice(1).map(m => <button type="button" className="play" key={m.die} onClick={() => {move(m); actions.focus(0);}}>Bear off with {m.die}</button>)}</div>
    {action('End turn', ready && s.rolled && !legal.length, end)}
    {action('Undo', ready && canUndo(s), undo, false)}
  </div>;
}

/** Says where the selected checker can go, and with which die. */
export function choices(legal: Move[], selected: number): string {
  const moves = legal.filter(m => m.from === selected);
  return `Point ${selected + 1} selected: ` + moves.map(m => `${moveText(m).replace(/^\d+ /, '')} with the ${m.die}`).join(', or ') + '.';
}
