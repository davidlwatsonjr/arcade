import {useRef} from 'react';
import {useBoardFocus} from '../../hooks/useBoardFocus';
import type {MatchBoardProps} from '../../multiplayer/boards';
import {MatchMessage} from '../../multiplayer/MatchMessage';
import {waiting} from '../../multiplayer/matchPresentation';
import type {Action, Event, View} from '../../../server/src/go-fish/match.mjs';
import {dealt, happened, person, received, type Told} from './engine';
import {Earlier, Table, ranksHeld} from './Table';

export default function MatchBoard({view, seat, names, canAct, over, submit, status, next}: MatchBoardProps<View, Action>) {
  const {hand, other, stock, last, result} = view, name = names[2 - seat] ?? 'Opponent', rival = person(name);
  const books = seat === 1 ? view.books : [view.books[1], view.books[0]], [won, lost] = books.map(made => made.length);
  const held = ranksHeld(hand), focus = useBoardFocus(0, held.length), position = JSON.stringify(view);

  // A player can ask several times in a row. Tell what is new since the board last changed, and list what came before.
  // A page that just opened tells only the latest ask.
  const told = useRef<{position: string; from: number; last: Event[]}>({position: '', from: 0, last: []}), before = told.current;
  if (before.position !== position) {
    const more = before.last.length > 0 && last.length > before.last.length && before.last.every((event, i) => JSON.stringify(event) === JSON.stringify(last[i]));
    told.current = {position, from: more ? before.last.length : before.position && last[0]?.seat !== seat ? 0 : Math.max(0, last.length - 1), last};
  }
  const {from} = told.current, latest = last.at(-1);
  const mine = (event: Event): Told => ({...event, you: event.seat === seat, made: event.made.map(book => ({you: book.seat === seat, rank: book.rank})),
    refills: event.refills.map(refill => ({you: refill.seat === seat, card: refill.card}))});
  const tell = (i: number, then?: string, more?: string) => happened(mine(last[i]), rival, then, more, i > 0 && last[i - 1].rank === last[i].rank);

  const asksAgain = !over && !!latest?.again && (canAct || status === waiting);
  const then = over ? `${status}.` + (result === null ? '' : ` ${won} books to ${lost}.`)
    : asksAgain ? canAct ? 'Ask again.' : `${name} asks again.` : canAct ? latest ? 'Your turn.' : `Ask ${name} for a rank you hold.` : `${status}.`;
  const more = asksAgain ? canAct ? 'ask again' : `${name} asks again` : '';
  // Sending or offline: what happened was already told.
  const text = !over && !canAct && status !== waiting || over && result === null ? then
    : latest ? last.slice(from).map((_, i, news) => i < news.length - 1 ? tell(from + i) : tell(from + i, then, more)).join(' ') : [...dealt(books, rival), then].join(' ');

  return <div className="arc-game fish-game fish-match">
    <Table name={name} to={name} cards={other} stock={stock} books={books} held={held} added={latest && received(mine(latest))} yours={canAct} hint={!over}
      focus={focus} position={position} ask={rank => void submit({kind: 'ask', rank})} />
    <MatchMessage position={position} status={canAct ? undefined : status} over={over}>{text}</MatchMessage>
    {next(result === null ? undefined : `${won} books to ${lost}`)}
    {latest && latest.seat !== seat && <Earlier messages={last.slice(0, from).map((_, i) => tell(i))} />}
  </div>;
}
