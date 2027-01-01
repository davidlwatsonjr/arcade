import {describe,expect,it} from 'vitest';
import {recentGames,recentLimit,gameHighlights} from './recent';
import catalog from '../game-catalog.json';

const now=Date.parse('2026-12-27T23:59:00Z');
describe('New & Improved',()=>{
  it('uses real catalog titles and keeps the newest dates first',()=>{
    expect(Object.keys(gameHighlights).every(slug=>catalog.some(g=>g.slug===slug))).toBe(true);
    expect(recentGames(catalog,Date.parse('2026-12-31T23:59:00Z')).map(({game,kind})=>[game.slug,kind])).toEqual([
      ['backgammon','Improved'],['battleship','Improved'],['checkers','Improved'],['chess','Improved'],['chinese-checkers','Improved'],['connect-four','Improved'],
    ]);
  });
  it('excludes future and expired dates, including the exact UTC boundary',()=>{
    const games=catalog.slice(0,4);
    const highlights={
      [games[0].slug]:{kind:'New' as const,date:'2026-12-14'},
      [games[1].slug]:{kind:'Improved' as const,date:'2026-12-13'},
      [games[2].slug]:{kind:'New' as const,date:'2026-12-28'},
    };
    expect(recentGames(games,now,highlights).map(x=>x.game.slug)).toEqual([games[0].slug]);
    expect(recentGames(games,Date.parse('2026-12-28T00:00:00Z'),highlights).map(x=>x.game.slug)).toEqual([games[2].slug]);
    expect(recentGames(catalog,Date.parse('2027-02-01T00:00:00Z'))).toEqual([]);
  });
  it('caps the independent group and breaks same-day ties with new games, then name',()=>{
    const games=catalog.slice(0,10);
    const highlights=Object.fromEntries(games.map((g,i)=>[g.slug,{kind:i%2?'New' as const:'Improved' as const,date:'2026-12-27'}]));
    const recent=recentGames(games,now,highlights);
    expect(recent).toHaveLength(recentLimit);
    expect(recent.slice(0,5).every(x=>x.kind==='New')).toBe(true);
    expect(recent.slice(0,5).map(x=>x.game.name)).toEqual(games.filter((_,i)=>i%2).map(g=>g.name).sort((a,b)=>a.localeCompare(b)));
  });
});
