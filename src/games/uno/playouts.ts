import {canPlay,colors,type Card,type Color,type State} from './engine';

// Hard deals the cards it cannot see at random, plays every option to the end many times, and keeps the option that wins most.
// A card is one number here: color × 13 + kind, then the two wilds.
const kinds=['0','1','2','3','4','5','6','7','8','9','skip','reverse','draw2'];
const skip=10,reverse=11,drawTwo=12,wild=52,wildFour=53;
const code=(card:Card)=>card.color===null?card.kind==='wild'?wild:wildFour:colors.indexOf(card.color)*13+kinds.indexOf(card.kind);

const shadeOf=Uint8Array.from({length:54},(_,card)=>Math.floor(card/13)),faceOf=Uint8Array.from({length:54},(_,card)=>card>=wild?card:card%13);

const hands=[0,1,2,3].map(()=>new Uint8Array(108)),sizes=[0,0,0,0],held=[0,0,0,0];
const stock=new Uint8Array(108),pile=new Uint8Array(108);
let stocked=0,piled=0,top=0,color=0,kind=0,direction=1,turn=0,random=Math.random;

function shuffle(cards:number[]|Uint8Array,count:number){
  for(let i=count-1;i>0;i--){
    const j=Math.floor(random()*(i+1)),card=cards[i];
    cards[i]=cards[j];cards[j]=card;
  }
}
const step=()=>{turn=(turn+direction+4)&3;};
function take(count:number){
  for(;count>0;count--){
    if(!stocked){
      stock.set(pile.subarray(0,piled));
      stocked=piled;piled=0;
      shuffle(stock,stocked);
      if(!stocked)return;
    }
    hands[turn][sizes[turn]++]=stock[--stocked];
  }
}
/** Plays a card from the current hand. True when it was the last one. */
function put(index:number,choice:number){
  const hand=hands[turn],card=hand[index];
  hand[index]=hand[--sizes[turn]];
  if(!sizes[turn])return true;
  pile[piled++]=top;top=card;
  color=card>=wild?choice:shadeOf[card];kind=faceOf[card];
  if(kind===reverse)direction=-direction;
  step();
  if(kind===drawTwo||kind===wildFour){take(kind===drawTwo?2:4);step();}
  else if(kind===skip)step();
  return false;
}
function countColors(){
  const hand=hands[turn];
  held[0]=held[1]=held[2]=held[3]=0;
  for(let i=0;i<sizes[turn];i++)if(hand[i]<wild)held[shadeOf[hand[i]]]++;
}
const mostHeld=()=>held.indexOf(Math.max(held[0],held[1],held[2],held[3]));
/** The card to play, or -1. Opponents play like Medium; `careful` keeps wilds back and stays in a long color. */
function choose(careful:boolean){
  const hand=hands[turn],size=sizes[turn],next=sizes[(turn+direction+4)&3];
  let best=-1,most=-99;
  for(let i=0;i<size;i++){
    const card=hand[i],shade=shadeOf[card],face=faceOf[card],colored=card<wild;
    if(card===wildFour?held[color]>0:colored&&shade!==color&&(kind>=wild||face!==kind))continue;
    const attack=colored&&(face===skip||face===drawTwo);
    const worth=!careful?(colored&&shade===color?4:0)+(attack?2:0)
      :!colored?(card===wildFour?-7:-6)*(size<=2?.2:1)
      :held[shade]+(attack?next<=2?3.6:next<=4?1.8:.6:0);
    if(worth>most){most=worth;best=i;}
  }
  return best;
}
/** Plays on to the end and returns the winner, or -1 when nobody wins in time. */
function finish(me:number){
  for(let turns=0;turns<160;turns++){
    countColors();
    let index=choose(turn===me);
    if(index<0){
      const before=sizes[turn];
      take(1);
      if(sizes[turn]>before){
        countColors();
        // Nothing else was playable, so only the drawn card can be.
        index=choose(turn===me);
      }
      if(index<0){step();continue;}
    }
    const player=turn;
    if(put(index,hands[turn][index]>=wild?mostHeld():0))return player;
  }
  return -1;
}

/** Swaps out cards of a color that a player probably does not hold, because they drew when it was in play. */
function respect(state:State,me:number,hidden:number[]){
  let from=0;
  state.hands.forEach((hand,seat)=>{
    if(seat===me)return;
    const end=from+hand.length,missing=state.lacks?.[seat]?colors.indexOf(state.lacks[seat]):-1;
    for(let i=from,spare=end;missing>=0&&i<end;i++){
      if(hidden[i]>=wild||shadeOf[hidden[i]]!==missing)continue;
      while(spare<hidden.length&&hidden[spare]<wild&&shadeOf[hidden[spare]]===missing)spare++;
      if(spare===hidden.length)break;
      const card=hidden[i];hidden[i]=hidden[spare];hidden[spare++]=card;
    }
    from=end;
  });
}

/** Draws one card and plays it when it fits, then plays on. Returns the winner. */
function drawFirst(me:number){
  const drawn=sizes[me];
  countColors();
  const same=held[color];
  take(1);
  if(sizes[me]>drawn){
    const card=hands[me][drawn],shade=shadeOf[card];
    if(card===wildFour?!same:card===wild||shade===color||kind<wild&&faceOf[card]===kind){
      countColors();
      return put(drawn,card>=wild?mostHeld():0)?me:finish(me);
    }
  }
  step();
  return finish(me);
}

export type Move={card:Card;color?:Color}|'draw'|'pass';
/** The move that wins most often. It knows its own hand, the discards, how many cards each player holds,
 * and which color was in play when a player last drew. */
export function bestMove(state:State,playouts:number,source:()=>number=Math.random):Move{
  random=source;
  const me=state.turn,wait:Move=state.drawnId===null?'draw':'pass',seen=new Set<number>();
  let options:{move:Move;code:number;choice:number;wins:number}[]=[];
  for(const card of state.hands[me]){
    if(!canPlay(state,card)||seen.has(code(card)))continue;
    seen.add(code(card));
    const choices=card.color===null?colors:[undefined];
    choices.forEach((choice,i)=>options.push({move:{card,color:choice},code:code(card),choice:i,wins:0}));
  }
  // The last card always wins, and with nothing to play there is no choice.
  if(!options.length||state.hands[me].length===1)return options[0]?.move??wait;
  options.push({move:wait,code:-1,choice:0,wins:0});

  const mine=state.hands[me].map(code),last=state.discard[state.discard.length-1],under=state.discard.slice(0,-1).map(code);
  // Other hands and the stock go into one pack, so nothing hidden can be read from it.
  const hidden=[...state.stock,...state.hands.flatMap((hand,seat)=>seat===me?[]:hand)].map(code).sort((a,b)=>a-b);
  for(let round=1;round<=playouts&&options.length>1;round++){
    shuffle(hidden,hidden.length);
    respect(state,me,hidden);
    for(const option of options){
      let dealt=0;
      state.hands.forEach((hand,seat)=>{
        sizes[seat]=hand.length;
        for(let i=0;i<hand.length;i++)hands[seat][i]=seat===me?mine[i]:hidden[dealt++];
      });
      stocked=hidden.length-dealt;
      for(let i=0;i<stocked;i++)stock[i]=hidden[dealt+i];
      pile.set(under);piled=under.length;
      top=code(last);kind=faceOf[top];
      color=colors.indexOf(state.color);direction=state.direction;turn=me;
      let winner:number;
      if(option.code>=0)winner=put(mine.indexOf(option.code),option.choice)?me:finish(me);
      else if(wait==='draw')winner=drawFirst(me);
      else{step();winner=finish(me);}
      option.wins+=winner===me?1:winner<0?.25:0;
    }
    // Stop spending time on options that are clearly behind.
    if(round%60===0){
      const lead=Math.max(...options.map(option=>option.wins))/round;
      options=options.filter(({wins})=>{
        const rate=wins/round;
        return lead-rate<=2.6*Math.sqrt((lead*(1-lead)+rate*(1-rate)+.01)/round);
      });
    }
  }
  return options.reduce((best,option)=>option.wins>best.wins?option:best).move;
}
