import {useState} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {waiting} from '../../multiplayer/matchPresentation';
import type {Action, View} from '../../../server/src/farkle/match.mjs';
import {choice, goal, happened, resultDetail, selectedPoints, toggle, unscored, type State} from './engine';
import {Actions, DiceTray} from './parts';

export default function MatchBoard({view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const {score, turn, dice, kept, unbanked, last, result} = view, name = names[2 - seat] ?? 'Opponent', yours = turn === seat && !over;
  const position = JSON.stringify(view);
  // Dice selected to keep stay on this device until Keep sends them.
  const [draft, setDraft] = useState<{from: string; selected: number[]}>();
  const selected = yours && draft?.from === position ? draft.selected : [];
  const s: State = {score: seat === 1 ? score : [score[1], score[0]], turn: yours ? 0 : 1, dice, kept, unbanked, selected, phase: dice.length ? 'choose' : 'roll',
    winner: result === null ? null : result === seat ? 0 : 1, final: result !== null && last?.kind === 'bank' ? last.points : undefined, round: 1, message: ''};
  const focus = useBoardFocus(1), lost = last?.kind === 'farkle' ? last : null, problem = unscored(s), earned = selectedPoints(s);
  const rolled = `olled ${dice.join(', ')}.`;
  function latest() {
    if (dice.length) return !yours ? `${name} r${rolled}` : selected.length ? choice(s) : `R${rolled} ${choice(s)}`;
    if (last) return (lost ? `${last.seat === seat ? 'R' : name + ' r'}olled ${lost.dice.join(', ')}. ` : '') + happened(last, last.seat === seat, name, kept);
    return yours ? `You start. Roll six dice. First to ${goal} wins.` : '';
  }
  const prompt = canAct ? dice.length || !last && yours ? '' : last?.kind === 'keep' ? `Roll ${kept ? `${6 - kept} ${kept === 5 ? 'die' : 'dice'}` : 'them'} or bank ${unbanked}.` : 'Your turn.' : `${status}.`;
  const text = over ? `${status}.` + (result === null ? '' : ' ' + resultDetail(s, name, name))
    : canAct || status === waiting ? [latest(), prompt].filter(Boolean).join(' ') : status;

  return <div className="arc-game farkle-game farkle-match">
    <div className="fk-points" role="group" aria-label="Points">
      {[0, 1].map(side => {
        const now = !over && (side === 0) === yours;
        return <div key={side} data-turn={now || undefined}><span>{side ? name : 'You'}{now && <i className="sr-only">, on turn</i>}</span> <b>{s.score[side]}</b></div>;
      })}
      <div className={lost ? 'lost' : undefined}><span>{lost ? 'Lost' : 'This turn'}</span> <b>{lost ? lost.points : unbanked}</b></div>
    </div>
    <DiceTray label={lost ? lost.seat === seat ? 'Your losing roll' : `${name}’s losing roll` : yours || over ? 'Dice' : `${name}’s dice`} dice={lost?.dice ?? dice} kept={kept} lost={!!lost}
      selected={selected} problem={problem} disabled={!yours} locked={yours && !canAct} toggle={i => setDraft({from: position, selected: toggle(s, i).selected})} />
    {!over && <Actions focus={focus} yours={yours} ready={canAct} choosing={dice.length > 0} earned={earned} kept={kept} unbanked={unbanked}
      keep={() => void submit({kind: 'keep', dice: selected})} roll={() => void submit({kind: 'roll'})} bank={() => void submit({kind: 'bank'})} />}
    <MatchMessage position={position} status={canAct ? undefined : status} over={over}>{text}</MatchMessage>
    {next(result === null ? undefined : `${s.score[0]} to ${s.score[1]} points`)}
  </div>;
}
