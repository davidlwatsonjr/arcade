import {describe,it,expect} from 'vitest';import {fresh,deal,value,hit,stand,dealerStep,type Card} from './engine';
const c=(rank:number):Card=>({rank,suit:'♠'});
describe('blackjack',()=>{it('treats aces flexibly',()=>{expect(value([c(1),c(9)])).toBe(20);expect(value([c(1),c(9),c(4)])).toBe(14)});it('rejects unaffordable bet',()=>expect(deal(fresh(),9999).phase).toBe('bet'));it('deals four cards and reserves stake',()=>{const deck=[...Array.from({length:15},()=>c(2)),c(10),c(8),c(9),c(7)];const s=deal({...fresh(),deck},25);expect(s.player).toHaveLength(2);expect(s.dealer).toHaveLength(2);expect(s.bankroll).toBe(975)});
it('draws one dealer card per step and settles the wager once', () => {
  const pending = stand({...fresh(), phase:'player', bet:10, bankroll:990,
    player:[c(10),c(9)], dealer:[c(4),c(6)], deck:[c(5),c(3)]});
  expect(pending.phase).toBe('dealer');
  const first = dealerStep(pending);
  expect(first.dealer).toHaveLength(3);
  expect(first.phase).toBe('dealer');
  expect(hit(first)).toBe(first);
  const result = dealerStep(first);
  expect(result).toMatchObject({ phase:'result', wins:1, bankroll:1010 });
  expect(dealerStep(result)).toBe(result);
});
it('only hits on player turn',()=>{const s=fresh();expect(hit(s)).toBe(s)})});
