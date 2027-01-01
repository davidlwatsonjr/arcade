import {useState} from 'react';
import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {boardName, cellLabel, legalMoves, sendsTo, where, winningLines, type Rival, type State} from './engine';
import './style.css';

/** Nine boards. A cell that cannot be played stays focusable, and `refuse` answers a press on it. */
export function Board({s, focus, canPlay, rival = 'computer', play, refuse}: {
  s: State;
  focus: ReturnType<typeof useBoardFocus>;
  canPlay: boolean;
  rival?: Rival;
  play: (cell: number) => void;
  refuse: (cell: number) => void;
}) {
  // A tap also focuses a cell, after the finger has left; only keyboard focus previews.
  const [pointed, setPointed] = useState<number | null>(null);
  const [focused, setFocused] = useState<number | null>(null);
  const aim = pointed ?? focused;
  const legal = new Set(canPlay ? legalMoves(s) : []);
  const next = aim !== null && legal.has(aim) ? sendsTo(s, aim) : [];
  const lines = winningLines(s.boards);
  const won = new Set(lines.flat());
  return <div ref={focus.board} className="utt-board" role="group" aria-label="Ultimate Tic-Tac-Toe, nine boards. Use the arrow keys to move between cells.">
    {s.boards.map((result, b) => {
      const first = b * 9;
      const open = [...legal].some(cell => Math.floor(cell / 9) === b);
      return <div key={b} className="utt-mini" data-legal={open || undefined} data-next={next.includes(b) || undefined}
        data-result={result ?? undefined} data-won={won.has(b) || undefined} role="group"
        aria-label={boardName(b) + (result ? result === 'draw' ? ', drawn' : ', won by ' + result : '') + (won.has(b) ? ', winning line' : '')}>
        <div className="utt-cells">{s.cells.slice(first, first + 9).map((mark, i) => {
          const cell = first + i, can = legal.has(cell), square = focus.square(cell), sends = can ? sendsTo(s, cell) : [];
          return <button type="button" key={cell} {...square} data-last={s.last === cell || undefined}
            className={'utt-cell' + (mark === 'X' ? ' human' : mark === 'O' ? ' computer' : '')} aria-disabled={!can || undefined}
            aria-label={cellLabel(cell) + ', ' + (mark ?? 'empty') + (s.last === cell ? ', last move' : '')
              + (can ? ', legal move' + (sends.length ? `, sends the ${rival} to ` + where(sends) : '') : '')}
            onFocus={event => {square.onFocus(); setFocused(event.currentTarget.matches(':focus-visible') ? cell : null);}} onBlur={() => setFocused(null)}
            onPointerEnter={() => setPointed(cell)} onPointerLeave={() => setPointed(null)}
            onClick={() => (can ? play : refuse)(cell)}>{mark ?? (can ? <i /> : null)}</button>;
        })}</div>
        {result && <div className="utt-overlay" aria-hidden="true">{result === 'draw' ? '=' : result}</div>}
      </div>;
    })}
    {lines.length > 0 && <svg className="utt-strike" viewBox="0 0 3 3" aria-hidden="true">
      {lines.map(([from, , to]) => <line key={from + '-' + to}
        x1={from % 3 + .5} y1={Math.floor(from / 3) + .5} x2={to % 3 + .5} y2={Math.floor(to / 3) + .5} />)}
    </svg>}
  </div>;
}
