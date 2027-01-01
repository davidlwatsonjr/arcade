import type {useBoardFocus} from '../../hooks/useBoardFocus';
import {owner, pitName, stores, type lastMove} from './engine';
import './style.css';

const rows = [[12, 11, 10, 9, 8, 7], [0, 1, 2, 3, 4, 5]];

/** Both rows of pits with the stores between them. A pit that cannot be played stays focusable. */
export function Board({pits, legal, last, falling, focus, rival = 'Computer', play}: {
  pits: readonly number[];
  legal: readonly number[];
  last: ReturnType<typeof lastMove>;
  /** The pit or store that takes a seed right now. */
  falling?: number;
  focus: ReturnType<typeof useBoardFocus>;
  /** What the far side is called. */
  rival?: string;
  play: (pit: number) => void;
}) {
  const marks = (pit: number) => ({'data-last': falling === pit || last?.end === pit || undefined, 'data-from': last?.from === pit || undefined,
    'data-emptied': last?.emptied.includes(pit) || undefined});
  return <div ref={focus.board} className="ex-mancala" role="group" aria-label="Mancala board. Use the arrow keys to move between pits.">
    {rows.map((row, r) => <div className="ex-mancala-line" key={r}>{row.map((pit, i) => {
      const can = legal.includes(pit);
      return <button type="button" key={pit} {...focus.square(r * 6 + i)} {...marks(pit)} className={owner(pit) ? 'bot' : undefined}
        aria-disabled={!can || undefined} onClick={() => {if (can) play(pit);}}
        aria-label={`${pitName(pit, rival)}, ${pits[pit]} ${pits[pit] === 1 ? 'seed' : 'seeds'}` + (last?.from === pit ? ', sown last' : '')
          + (last?.emptied.includes(pit) ? ', captured' : last?.end === pit ? ', last seed' : '') + (can ? ', playable' : '')}>{pits[pit]}</button>;
    })}</div>)}
    <div className="ex-stores">
      {[1, 0].map(side => <div key={side} className={side ? 'bot' : undefined} {...marks(stores[side])}>
        <span>{side ? rival + ' store' : 'Your store'}</span> <strong>{pits[stores[side]]}</strong>
      </div>)}
      <svg className="ex-sowing" viewBox="0 0 48 24" aria-hidden="true"><path d="M44 6H6M11 2 6 6l5 4M4 18h38M37 14l5 4-5 4" /></svg>
    </div>
  </div>;
}
