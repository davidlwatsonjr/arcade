import {describe,it,expect} from 'vitest';import {computer} from './computer';
import save from '../../../browser-tests/fixtures/uno-save.json';
import {cardName,cardPoints,gameWinner,nextRound,pointsGame,whyNot,deck,start,canPlay,play,draw,pass,type State,type Card,type Side} from './engine';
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
  it('notes the color a player drew for until they draw unseen cards',()=>{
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

describe('Uno to 500 points',()=>{
  const hands=(winner:Side,last:Card,left:Card[][]):State['hands']=>{const all=[...left];all.splice(winner,0,[last]);return all as State['hands'];};
  const game=(scores:number[],round=3)=>({...pointsGame(),scores:scores as State['wins'],round});
  /** The winner plays a last red 1. The others hold 7 + 20 + 50 = 77 points. */
  const win=(winner:Side,scores?:number[],last=card(1,'1'))=>play({...start([5,6,7,8]),turn:winner,color:'red',discard:[card(200,'5')],
    hands:hands(winner,last,[[card(2,'7','blue')],[card(3,'skip','green')],[card(4,'wild',null)]]),stock:[card(90,'9'),card(91,'draw2'),card(92,'wild4',null),card(93,'3')],
    ...scores&&{game:game(scores)}},1,last.color?undefined:'blue');

  it.each([['0',0],['1',1],['5',5],['9',9],['skip',20],['reverse',20],['draw2',20],['wild',50],['wild4',50]] as const)('counts %s as %i',(kind,points)=>
    expect(cardPoints(card(1,kind))).toBe(points));
  it('counts a whole pack once',()=>expect(deck().reduce((sum,c)=>sum+cardPoints(c),0)).toBe(2*4*45+24*20+8*50));
  it.each([0,1,2,3] as const)('gives the round to seat %i, and the game at or past 500',winner=>{
    for(const [before,over] of [[422,false],[423,true],[424,true]] as const){
      const scores=[10,20,30,40];scores[winner]=before;
      const s=win(winner,scores),wins=[5,6,7,8];
      if(over)wins[winner]++;
      expect(s.game!.scores).toEqual(scores.map((n,i)=>i===winner?n+77:n));
      expect([s.winner,gameWinner(s),s.wins]).toEqual([winner,over?winner:null,wins]);
      if(over)expect(nextRound(s)).toBe(s);
      else expect(nextRound(s)).toMatchObject({winner:null,wins,game:{target:500,scores:s.game!.scores,round:4}});
      // Nothing can be played or counted again, also after a reload.
      const saved=JSON.parse(JSON.stringify(s)) as State;
      expect([play(saved,1),draw(saved),pass(saved),computer(saved)]).toEqual([saved,saved,saved,saved]);
    }
  });
  it('counts the cards that the last card makes the next player draw',()=>{
    expect(win(0,[0,0,0,0],card(1,'draw2')).game!.scores[0]).toBe(77+3+50);
    expect(win(0,[0,0,0,0],card(1,'wild4',null)).game!.scores[0]).toBe(77+3+50+20+9);
  });
  it('keeps a single round as it was',()=>{
    const s=win(2);
    expect(s).not.toHaveProperty('game');
    expect([s.winner,gameWinner(s),s.wins,s.message]).toEqual([2,2,[5,6,8,8],'North wins!']);
    expect(nextRound(s)).toBe(s);
    expect(save).not.toHaveProperty('game');
  });
  it('always ends with one winner at 500 or more',()=>{
    const yours=(s:State)=>{const open=s.hands[0].find(c=>canPlay(s,c));return open?play(s,open.id,open.color?undefined:'red'):s.drawnId===null?draw(s):pass(s);};
    let s=start(undefined,Math.random,pointsGame());
    for(let n=0;gameWinner(s)===null&&n<100000;n++)s=s.winner!==null?nextRound(s):s.turn===0?yours(s):computer(s,'easy');
    expect(s.game!.scores.filter(score=>score>=500)).toEqual([s.game!.scores[gameWinner(s)!]]);
    expect(s.wins.reduce((a,b)=>a+b)).toBe(1);
    expect(s.game!.round).toBeGreaterThan(1);
  });
});
