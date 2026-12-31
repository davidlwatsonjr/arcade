import { options, type State as Backgammon } from '../games/backgammon/engine';
import { legalCards, cardLabel, trickWinner, type SpadesState } from '../games/spades/engine';
import { allowed, pip, label, symbol, scoreHand, type Card as CribCard, type State as Cribbage } from '../games/cribbage/engine';
import { outcome, type Board } from '../games/tic-tac-toe/logic';
import { drop, validColumns, winner, type Grid } from '../games/connect-four/engine';

export function backgammonTip(game: Backgammon, selected: number | 'bar' | null): string | null {
  if (game.winner !== null) return 'Compare the pip counts, then start a new game to practice another race.';
  if (game.turn !== 0) return null;
  if (!game.rolled) return 'Roll dice. Each die permits one move, and doubles give four moves.';
  const moves = options(game);
  if (!moves.length) return game.dice.length ? 'End your turn. No move using the remaining dice is legal.' : 'Check your moves. Undo any you regret, then end your turn.';
  const move = moves.find(m => m.from === selected) ?? moves[0];
  const from = move.from === 'bar' ? 'the bar' : 'point ' + (move.from + 1);
  const to = move.to === 'off' ? 'Bear off' : 'Move to point ' + (move.to + 1);
  return (move.from === selected || move.from === 'bar' ? '' : 'Select ' + from + '. ') + to + ' using the ' + move.die + '. ' +
    (move.from === 'bar' ? 'Checkers on the bar must re-enter first.' :
      move.to === 'off' ? 'Removing checkers brings you closer to winning.' : 'This uses an available die and lands on a legal point.');
}

export function spadesTip(game: SpadesState, early: boolean, selectedBid: number | null): string | null {
  if (game.stage === 'hand-end' || game.stage === 'game-over') return 'Review your team’s bid, tricks and bags before starting the next hand.';
  if (game.currentPlayer !== 0 || game.stage === 'trick-end') return null;
  if (game.stage === 'bidding') {
    const aces = game.hands[0].filter(c => c.rank === 14).length;
    const spades = game.hands[0].filter(c => c.suit === 'S').length;
    return selectedBid !== null ? 'You selected ' + selectedBid + '. Confirm only if it fits your hand. Extra tricks add bags; falling short of the contract costs points.' :
      'Count likely winners before bidding. You have ' + aces + ' ace(s) and ' + spades + ' spade(s). Account for high cards and trump without counting every low spade as a guaranteed trick.';
  }
  const cards = legalCards(game.hands[0], game.trick, game.spadesBroken, early);
  if (!cards.length) return null;
  const sorted = [...cards].sort((a,b)=>a.rank-b.rank);
  const nil = game.bids[0] === 0;
  const partnerWinning = game.trick.length > 0 && trickWinner(game.trick) === 2;
  const wins = (card: typeof cards[number]) => trickWinner([...game.trick,{seat:0,card}])===0;
  const target = (game.bids[0]??0)+(game.bids[2]??0);
  const needs = game.tricks[0]+game.tricks[2] < target;
  const choice = nil ? sorted.filter(c=>!wins(c)).at(-1)??sorted[0] :
    needs&&!partnerWinning&&game.trick.length ? sorted.find(wins)??sorted[0] : sorted[0];
  const why = nil ? 'With a Nil bid, try to avoid taking tricks.' :
    partnerWinning ? 'Your partner currently leads this trick, so conserve strong cards.' :
    needs&&game.trick.length&&wins(choice) ? 'This currently takes the lead and your team still needs tricks. Later cards may beat it.' :
    'A low legal card conserves higher cards for later tricks.';
  return 'Consider '+cardLabel(choice)+'. '+why+
    (game.trick.length?' Follow the led suit whenever you can.':' Only legal leads are highlighted.');
}

export function cribbageTip(s: Cribbage, chosen: string[]): string | null {
  if (s.phase === 'discard') {
    if(chosen.length===2)return 'Send the two selected cards to the crib. The four you keep will score with the starter.';
    const hand=s.hands[0];
    // Evaluate possible visible-hand scores using hypothetical starter cards, not the stored deck.
    const starters=(['S','H','D','C'] as const).flatMap(suit=>Array.from({length:13},(_,i)=>({id:suit+(i+1),suit,rank:i+1})))
      .filter(c=>!hand.some(h=>h.id===c.id));
    let best: CribCard[] = [], bestValue=-Infinity;
    for(let i=0;i<hand.length;i++)for(let j=i+1;j<hand.length;j++){
      const pair=[hand[i],hand[j]];
      if(!chosen.every(id=>pair.some(c=>c.id===id)))continue;
      const keep=hand.filter(c=>!pair.includes(c));
      const expected=starters.reduce((n,c)=>n+scoreHand(keep,c),0)/starters.length;
      const cribPotential=Number(pair[0].rank===pair[1].rank)*2+Number(pip(pair[0])+pip(pair[1])===15)*2;
      const rating=expected+(s.dealer===0?1:-1)*cribPotential;
      if(rating>bestValue){bestValue=rating;best=pair;}
    }
    if(!best.length)return 'Select two cards for the crib. Keep pairs, runs and combinations that make 15.';
    return 'Consider sending '+best.map(c=>label(c.rank)+symbol[c.suit]).join(' and ')+' to the crib. '+
      'This keeps a promising four-card hand and accounts for '+(s.dealer===0?'your own crib.':'the opponent’s crib.');
  }
  if (s.phase !== 'peg') return 'Review the hand score, then continue to the next hand.';
  if (s.turn !== 0) return null;
  const cards = allowed(s, 0);
  if (!cards.length) return 'Say Go. None of your cards can keep the running count at 31 or less.';
  const scoring = cards.find(c => s.count + pip(c) === 31 || s.count + pip(c) === 15)
    ?? cards.find(c => c.rank === s.sequence.at(-1)?.rank);
  const c = scoring ?? cards[0];
  const count = s.count + pip(c);
  return 'Play ' + label(c.rank) + symbol[c.suit] + '. ' +
    (count === 31 || count === 15 ? 'This makes ' + count + ' for two points.' :
      c.rank === s.sequence.at(-1)?.rank ? 'This matches the last rank for pegging points.' : 'The running count becomes ' + count + ', within the limit of 31.');
}

export function ticTacToeTip(board: Board, computerTurn: boolean): string | null {
  if (outcome(board)) return 'Start another game to practice winning lines and blocking threats.';
  if (computerTurn) return null;
  const moves = board.flatMap((v,i)=>v===null?[i]:[]);
  const wins = (i:number, player:'X'|'O') => outcome(board.map((v,j)=>i===j?player:v)) === player;
  const win = moves.find(i=>wins(i,'X')), block = moves.find(i=>wins(i,'O'));
  const i = win ?? block ?? [4,0,2,6,8,...moves].find(i=>moves.includes(i))!;
  return 'Play row ' + (Math.floor(i/3)+1) + ', column ' + (i%3+1) + '. ' +
    (win!==undefined ? 'This completes three in a row.' : block!==undefined ? 'This blocks an immediate computer win.' : 'The center and corners open multiple winning lines.');
}

export function connectFourTip(board: Grid, thinking: boolean): string | null {
  if (winner(board)) return 'Start another round and look for threats in all four directions.';
  if (thinking) return null;
  const moves = validColumns(board);
  const win = moves.find(c=>winner(drop(board,c,1)!)===1);
  const block = moves.find(c=>winner(drop(board,c,2)!)===2);
  const c = win ?? block ?? [...moves].sort((a,b)=>Math.abs(a-3)-Math.abs(b-3))[0];
  return c===undefined ? null : 'Try column ' + (c+1) + '. ' +
    (win!==undefined ? 'This completes four in a row.' : block!==undefined ? 'This blocks an immediate computer win.' : 'Central columns give discs more possible four-in-a-row connections.');
}
