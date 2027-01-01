import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {waiting} from '../../multiplayer/matchPresentation';
import {useNews} from '../../multiplayer/useNews';
import type {Action, Event, View} from '../../../server/src/tonk/match.mjs';
import {spoken, spokenGroup} from './engine';
import {TonkTable} from './TonkTable';

/** Why the round ended, for the player in this seat. */
function reason({end, result, last}: View, seat: number, name: string): string | undefined {
  if (!end) return;
  const own = end.totals[seat - 1], other = end.totals[2 - seat], won = result === seat;
  if (end.why === 'natural') return result === 'draw' ? 'Natural Tonk for both! Both hands total 50.'
    : won ? 'Natural Tonk! Your five cards total 50.' : `Natural Tonk for ${name}! Their five cards total 50.`;
  if (end.why === 'out') return `${won ? 'You' : name} went out with no cards left.`;
  if (end.why === 'stock') return own === other ? `The stock ran out. Both hands total ${own}.`
    : `The stock ran out, so the lower hand wins. You have ${own} and ${name} has ${other}.`;
  const mine = last.at(-1)?.seat === seat;
  return (mine ? `You knocked with ${own}. ${name} has ${other}` : `${name} knocked with ${other}. You have ${own}`)
    + (own === other ? ', and a tie goes against the player who knocked.' : mine !== won ? ', which is lower: undercut!' : '.');
}

export default function MatchBoard({view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const {turn, phase, hand, other, stock, top, melds, drawnId, locked, lastStock, last, end} = view, name = names[2 - seat] ?? 'Opponent';
  const position = JSON.stringify(view), news = useNews(position, last), yours = turn === seat && !over;

  function tell(event: Event): string {
    const own = event.seat === seat, who = own ? 'You' : name;
    if (event.kind === 'draw') {
      const renewed = event.reshuffled ? ` after the discard pile was shuffled into ${lastStock ? 'the last stock' : 'a new stock'}` : '';
      if (event.from === 'discard') return `${who} took the ${spoken(event.card!)}`;
      return own ? `You drew the ${spoken(event.card!)}${renewed}` : `${name} drew from the stock${renewed}`;
    }
    if (event.kind === 'meld') return `${who} laid down ${spokenGroup(event.cards)}`;
    if (event.kind === 'layoff') return `${who} added the ${spoken(event.card)} to ${event.to === seat ? 'your' : own ? `${name}’s` : 'their own'} meld`;
    return event.kind === 'discard' ? `${who} discarded the ${spoken(event.card)}` : `${who} knocked`;
  }
  // The reason tells a knock and an empty stock itself.
  const told = news.filter(event => event.kind !== 'knock' && !(event.kind === 'draw' && event.card === null)).map(tell);
  const why = reason(view, seat, name);
  const text = over ? [status, ...why ? [...told, why.replace(/\.$/, '')] : []].join('. ')
    : !canAct && status !== waiting ? status
    : [...told, yours ? phase === 'draw' ? 'Your turn: draw a card' : '' : waiting].filter(Boolean).join('. ');

  return <div className="tonk-game tonk-match">
    <TonkTable game={{hand, other, stock, top: top ?? undefined, melds: seat === 1 ? melds : [melds[1], melds[0]], drawnId, locked, lastStock, shown: end?.hands[2 - seat]}}
      step={yours ? phase === 'draw' ? 'draw' : 'action' : null} over={over} ready={canAct} position={position} rival={{name, inText: name}}
      knockRisk={`${name} wins if their total is equal or lower.`}
      on={{draw: from => void submit({kind: 'draw', from}), meld: cards => void submit({kind: 'meld', cards}), knock: () => void submit({kind: 'knock'}),
        layoff: (card, side, meld) => void submit({kind: 'layoff', card, seat: (side ? 3 - seat : seat) as 1 | 2, meld}), discard: card => void submit({kind: 'discard', card})}}>
      {note => <>
        <MatchMessage position={position} status={canAct ? undefined : status} over={over}>{note ?? (/[.!…]$|^Offline$/.test(text) ? text : text + '.')}</MatchMessage>
        {next(why)}
      </>}
    </TonkTable>
  </div>;
}
