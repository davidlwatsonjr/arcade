import { Modal } from '../../components/Modal';
import {statistics,type DrawCount,type State} from './engine';

export const clock=(seconds:number)=>Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');

export function SolitaireStatistics({state,onClose}:{state:State,onClose:()=>void}) {
  const stats=statistics(state);
  const earlierWins=Math.max(0,state.wins-stats[1].wins-stats[3].wins);
  return <Modal id="solitaire-statistics" title="Solitaire statistics" closeLabel="Close statistics" footerLabel="Close" onClose={onClose}>
    <div className="settings-dialog-body sol-statistics">
      <div className="sol-stat-total"><strong>{state.wins}</strong><span>Lifetime wins</span></div>
      <div className="sol-stat-modes">
        {([1,3] as DrawCount[]).map(mode=>{
          const record=stats[mode];
          const rate=record.played?Math.round(100*record.wins/record.played)+'%':'—';
          return <section key={mode} aria-label={'Draw '+mode+' statistics'}>
            <h3>Draw {mode}</h3>
            <dl>
              <div><dt>Games played</dt><dd>{record.played}</dd></div>
              <div><dt>Wins</dt><dd>{record.wins}</dd></div>
              <div><dt>Win rate</dt><dd>{rate}</dd></div>
              <div><dt>Best time</dt><dd>{record.bestSeconds===null?'—':clock(record.bestSeconds)}</dd></div>
              <div><dt>Fewest moves</dt><dd>{record.bestMoves??'—'}</dd></div>
              <div><dt>Best score</dt><dd>{record.bestScore??'—'}</dd></div>
            </dl>
          </section>;
        })}
      </div>
      <p className="settings-note">Games count once play starts. Best results are recorded on wins.</p>
      {earlierWins>0 && <p className="settings-note">{earlierWins} earlier {earlierWins===1?'win':'wins'} included in the lifetime total.</p>}
    </div>
  </Modal>;
}
