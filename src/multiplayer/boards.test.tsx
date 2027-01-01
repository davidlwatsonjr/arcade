import {renderToStaticMarkup} from 'react-dom/server';
import {describe, expect, it} from 'vitest';
import catalog from '../game-catalog.json';
import {boardFor, LaterBoard, type MatchBoardProps} from './boards';
import type {Match} from './client';
import {later, multiplayerGames, titles} from './games';
import {matchStatus, needsMove} from './matchPresentation';

const match = (extra: Partial<Match> = {}) => ({id: 'm', game: 'later-game', names: ['A', 'B'], seat: 2, turn: 2, canAct: true,
  outcome: null, revision: 1, updated: 0, gameView: {hand: ['7♠']}, ...extra}) as Match;

describe('Supported games', () => {
  it('offers only games the API supports', async () => {
    // A game may be on the server before the client offers it, never the other way round.
    const path = '../../server/src/pilot/games.mjs';
    const server = await import(/* @vite-ignore */ path) as {games: Map<string, unknown>; isOriginal: (game: string) => boolean};
    expect([...multiplayerGames].filter(game => !server.games.has(game))).toEqual([]);
    const originals = [...server.games.keys()].filter(server.isOriginal);
    expect([...multiplayerGames].filter(game => !(game in later)).sort()).toEqual(originals.sort());
  });
  it('uses the catalog title and has a board for each later game', () => {
    for (const [slug, title] of Object.entries(titles)) expect(catalog.find(game => game.slug === slug)?.name).toBe(title);
    for (const game of Object.keys(later)) expect(boardFor(game), game).toBeDefined();
    expect(boardFor('tic-tac-toe')).toBeUndefined();
    expect(boardFor('constructor')).toBeUndefined();
  });
});

describe('A later game', () => {
  const Board = ({view, seat, names, canAct, status, next}: MatchBoardProps<{hand: string[]}, object>) =>
    <p>{[view.hand.join(), 'seat ' + seat, names.join('/'), canAct ? 'can act' : 'waits', status].join(' | ')}{next('Twenty-one')}</p>;
  const shown = (extra: Partial<Match> = {}, online = true, busy = false) => renderToStaticMarkup(
    <LaterBoard board={Board} match={match(extra)} online={online} busy={busy} submit={async () => {}} next={reason => extra.outcome ? ` Rematch: ${reason}` : null}/>);
  it('gives its board the same facts for every seat and state', () => {
    expect(shown()).toContain('7♠ | seat 2 | A/B | can act | Your turn');
    expect(shown({canAct: false, turn: 1})).toContain('waits | Waiting for opponent');
    expect(shown({}, false)).toContain('waits | Offline');
    expect(shown({}, true, true)).toContain('waits | Sending…');
    expect(shown({canAct: false, turn: 1}, true, true)).toContain('waits | Waiting for opponent');
    expect(shown({outcome: 2, finishReason: 'played', canAct: false}, false)).toContain('waits | You won Rematch: Twenty-one');
  });
  it('takes the turn from canAct, including when both seats can act', () => {
    expect(needsMove(match({turn: 0}))).toBe(true);
    expect(needsMove(match({turn: 0, canAct: false}))).toBe(false);
    expect(needsMove(match({turn: 2, canAct: false}))).toBe(false);
    expect(needsMove(match({outcome: 1}))).toBe(false);
    expect(needsMove(match({replacementPending: {seat: 1, expires: 0}}))).toBe(false);
  });
  it('shows a result without a stored grid', () => {
    expect(matchStatus(match({outcome: 2, finishReason: 'played'}))).toBe('You won');
    expect(matchStatus(match({outcome: 1, finishReason: 'resigned'}))).toBe('You resigned');
    expect(matchStatus(match({outcome: 1}))).toBe('You lost');
  });
});
