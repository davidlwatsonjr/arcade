import {describe,it,expect} from 'vitest';import {computer} from './computer';
import save from '../../../browser-tests/fixtures/uno-save.json';
import {cardName,whyNot,deck,start,canPlay,play,draw,pass,type State,type Card,type Side} from './engine';
const card=(id:number,kind:Card['kind'],color:Card['color']='red'):Card=>({id,kind,color});
function fixture(kind:Card['kind'],turn:Side=0,direction:1|-1=1):State{const s=start();return {...s,turn,direction,color:'red',discard:[card(200,'5')],hands:[0,1,2,3].map(i=>i===turn?[card(201,kind,kind==='wild4'||kind==='wild'?null:'red'),card(202,'1','blue')]:[card(210+i,'2','green')]) as State['hands'],stock:deck().slice(0,50)}}
describe('Uno four players',()=>{
it('deals seven cards to each of four seats',()=>{const s=start();expect(s.hands.map(h=>h.length)).toEqual([7,7,7,7]);expect(s.stock.length).toBe(79);expect(new Set([...s.hands.flat(),...s.stock,...s.discard].map(c=>c.id)).size).toBe(108)});
it('cycles and wraps normal turns',()=>{expect(play(fixture('1',3),201).turn).toBe(0);expect(play(fixture('1',0,-1),201).turn).toBe(3)});
it('reverses direction and moves to previous seat',()=>{const n=play(fixture('reverse'),201);expect(n.direction).toBe(-1);expect(n.turn).toBe(3)});
it('skips exactly one opponent',()=>expect(play(fixture('skip'),201).turn).toBe(2));
it('draw two penalizes only next seat',()=>{const s=fixture('draw2',0,-1),n=play(s,201);expect(n.hands.map(h=>h.length)).toEqual([1,1,1,3]);expect(n.turn).toBe(2)});
it('wild four sets color and skips penalized player',()=>{const n=play(fixture('wild4',2),201,'green');expect(n.color).toBe('green');expect(n.hands[3]).toHaveLength(5);expect(n.turn).toBe(0)});
it('rejects wild four with current color held',()=>{const s=fixture('wild4');s.hands[0].push(card(300,'3'));expect(canPlay(s,s.hands[0][0])).toBe(false)});
it('draws once and passes in current direction',()=>{const s=fixture('1',0,-1);const n=draw(s);expect(n.hands[0]).toHaveLength(3);expect((n.drawnId!==null?pass(n):n).turn).toBe(3)});
it('all three bots can act',()=>{for(const seat of [1,2,3] as const){const s=fixture('1',seat);expect(computer(s)).not.toBe(s)}});
it('records winner at correct seat',()=>{const s=fixture('1',2);s.hands[2]=[s.hands[2][0]];const n=play(s,201);expect(n.winner).toBe(2);expect(n.wins).toEqual([0,0,1,0])});
it('rejects invalid cards',()=>{const s=start();expect(play(s,-1)).toBe(s)});
it('deck contains 108 unique cards',()=>expect(new Set(deck().map(c=>c.id)).size).toBe(108));
});

describe('Uno cards',()=>{
  const table=(hand:Card[],top:Card,extra:Partial<State>={}):State=>({...start(),hands:[hand,[card(210,'2','green')],[card(211,'2','green')],[card(212,'2','green')]],
    discard:[top],color:top.color??'red',turn:0,...extra});
  const top=card(200,'7','blue');
  it('matches by color, number or symbol, and nothing else',()=>{
    const hand=[card(1,'3','blue'),card(2,'7','green'),card(3,'3','green'),card(4,'skip','blue'),card(5,'skip','red')];
    expect(hand.map(c=>canPlay(table(hand,top),c))).toEqual([true,true,false,true,false]);
    expect(canPlay(table([card(5,'skip','red')],card(200,'skip','blue')),card(5,'skip','red'))).toBe(true);
  });
  it('says why a card cannot be played',()=>{
    const hand=[card(1,'3','red'),card(2,'wild4',null),card(3,'5','blue')],s=table(hand,top);
    expect(whyNot(s,hand[2])).toBeNull();
    expect(whyNot(s,hand[0])).toBe('Red 3 does not match blue or 7.');
    expect(whyNot(s,hand[1])).toBe('You can play a wild draw four only without a blue card.');
    expect(whyNot({...s,drawnId:3},hand[0])).toBe('Only the card you just drew can be played.');
    expect(whyNot(table(hand,card(200,'wild',null),{color:'green'}),hand[0])).toBe('Red 3 does not match green.');
    expect(cardName(card(9,'draw2','yellow'))).toBe('yellow draw two');
  });
  it('needs a color for a wild, then plays on in that color',()=>{
    const s=table([card(1,'wild',null),card(2,'1','red')],top);
    expect(play(s,1)).toBe(s);
    const next=play(s,1,'yellow');
    expect([next.color,next.turn,next.message]).toEqual(['yellow',1,'You played wild and chose yellow.']);
  });
  it('does not let a penalized player stack another draw two',()=>{
    const s=table([card(1,'draw2','blue'),card(2,'1','red')],top);
    s.hands[1]=[card(3,'draw2','blue')];
    const next=play(s,1);
    expect(next.hands[1]).toHaveLength(3);
    expect(next.turn).toBe(2);
  });
  it('keeps a playable drawn card as its own step, to play or to pass',()=>{
    const s=table([card(1,'3','red')],top,{stock:[card(5,'9','blue')]});
    const drew=draw(s);
    expect([drew.turn,drew.drawnId,drew.message]).toEqual([0,5,'You drew blue 9. Play it or pass.']);
    expect(draw(drew)).toBe(drew);
    expect(play(drew,1)).toBe(drew);
    expect(play(drew,5).turn).toBe(1);
    expect([pass(drew).turn,pass(drew).hands[0].length]).toEqual([1,2]);
  });
  it('passes after drawing a card that cannot be played, and says which',()=>{
    const next=draw(table([card(1,'3','red')],top,{stock:[card(5,'9','green')]}));
    expect([next.turn,next.drawnId,next.message]).toEqual([1,null,'You drew green 9. It cannot be played, so you passed.']);
  });
  it('never says what a computer drew',()=>{
    for(const drawn of [card(5,'9','blue'),card(5,'9','yellow')])
      expect(draw(table([card(1,'3','red')],top,{turn:1,stock:[drawn]})).message).toMatch(/^West drew a card( and passed)?\.$/);
  });
  it('recycles the discards into the stock but leaves the top card',()=>{
    const s=table([card(1,'3','red')],top,{stock:[]});
    s.discard=[card(6,'1','green'),card(7,'4','yellow'),top];
    const next=draw(s);
    expect(next.discard).toEqual([top]);
    expect([...next.stock,...next.hands[0]].map(c=>c.id).sort()).toEqual([1,6,7]);
  });
  it('wins on an action card, which still takes effect',()=>{
    const next=play(table([card(1,'draw2','blue')],top),1);
    expect([next.winner,next.wins,next.hands[1].length,next.message]).toEqual([0,[1,0,0,0],3,'You win!']);
  });
  it('notes the color a player had to draw for until they draw unseen cards',()=>{
    let s=draw(table([card(1,'3','red')],top,{stock:[card(5,'9','green'),card(6,'9','green')]}));
    expect(s.lacks).toEqual(['blue',null,null,null]);
    s={...s,turn:3,hands:[s.hands[0],s.hands[1],s.hands[2],[card(8,'draw2','blue'),card(9,'1','red')]]};
    expect(play(s,8).lacks).toEqual([null,null,null,null]);
  });
  it('resumes a game saved by the previous build',()=>{
    const s=save as unknown as State;
    expect([s.turn,s.direction,s.hands.map(h=>h.length)]).toEqual([0,-1,[6,10,5,7]]);
    const next=draw(s);
    expect(next.hands[0]).toHaveLength(7);
    expect(next.hands.slice(1)).toEqual(s.hands.slice(1));
  });
});
