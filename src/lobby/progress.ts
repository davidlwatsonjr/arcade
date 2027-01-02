import {saveStorageKey} from '../cloud/saves';
import {winner as connectFourWinner, type Grid} from '../games/connect-four/engine';
import {sumLogicLost} from '../games/sum-logic/engine';
import {gameWinner as dominoWinner,type DominoState} from '../games/dominoes/engine';
import {gameWinner as ginWinner,type State as GinState} from '../games/gin-rummy/engine';
import {gameWinner as tonkWinner,type State as TonkState} from '../games/tonk/engine';
import {gameWinner as unoWinner,type State as UnoState} from '../games/uno/engine';
import {seriesStarted,type Series} from '../games/hidden-rounds/rps';
/* Existing local saves are the source of truth. A freshly initialized game is NOT in progress. */
type Save=Record<string,unknown>;
const list=(v:unknown):unknown[]=>Array.isArray(v)?v:[];
const n=(v:unknown):number=>typeof v==='number'&&Number.isFinite(v)?v:0;
const obj=(v:unknown):Save=>v!==null&&typeof v==='object'&&!Array.isArray(v)?v as Save:{};
const nonzero=(v:unknown)=>list(v).some(x=>n(x)!==0);
const lines=[[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const isThreeDone=(v:unknown)=>{const b=list(v);return b.length===9&&(b.every(Boolean)||lines.some(([a,c,d])=>b[a]&&b[a]===b[c]&&b[a]===b[d]))};
const completeCards=(v:unknown)=>{const p=obj(v);return Object.values(p).reduce<number>((sum,cards)=>sum+list(cards).length,0)>=52};
export function hasGameInProgress(slug:string,saved:unknown,sumLogicChallenge=false):boolean{
 if(saved===null||saved===undefined)return false;
 const s=obj(saved);
 switch(slug){
  case 'word-tiles':return s.outcome==null&&n(s.moves)>0;
  case 'memory':return (n(s.moves)>0||list(s.open).length>0)&&list(s.matched).length<n(s.size);
  case 'snake':return s.status==='paused'&&list(s.snake).length>0;
  case 'hangman':{
    if(typeof s.answer!=='string'||!list(s.guesses).length)return false;
    const word=s.answer, guessed=list(s.guesses);
    return [...word].some(l=>!guessed.includes(l)) && guessed.filter(l=>!word.includes(String(l))).length<6;
  }
  case 'rock-paper-scissors':return s.pending!=null||seriesStarted(s.series as Series|undefined); // locked in, not yet revealed, or a series with a won round
  case 'tic-tac-toe':return list(saved).some(Boolean)&&!isThreeDone(saved);
  case 'connect-four':return list(saved).flatMap(list).some(x=>n(x)!==0)&&connectFourWinner(saved as Grid)===0;
  case 'ultimate-tic-tac-toe':return n(s.moves)>0&&!s.winner;
  case 'chess':return list(s.history).length>(s.side==='b'?1:0)&&s.complete!==true; // the computer opens for White
  case 'checkers':return !s.finished&&list(s.board).some((row,r)=>list(row).some((x,c)=>n(x)!==((r<3&&((r+c)%2===1))?-1:(r>4&&((r+c)%2===1))?1:0)));
  case 'backgammon':return s.winner==null&&(n(s.turns)>1||s.rolled===true||n(list(s.dice)[0])>0);
  case 'battleship':return s.winner==null&&n(s.shots)>0;
  case 'blackjack':return (s.phase==='player'||s.phase==='dealer')&&list(s.player).length>0;
  case 'chinese-checkers':return s.winner==null&&n(s.moves)>0;
  case 'cribbage':return s.winner==null&&(n(s.round)>1||s.phase!=='discard'||list(list(s.hands)[0]).length<6);
  // A game with points goes on until it has a winner, also between rounds. Without points, a computer can open
  // the first round on its own, also behind a match. That counts once you placed a tile or passed.
  case 'dominoes':return nonzero(s.scores)&&dominoWinner({...s,finished:s.finished??null} as DominoState)===null||s.finished==null&&list(s.chain).length>0&&(list(list(s.hands)[0]).length<7||n(list(s.passed)[0])>0);
  case 'euchre':return s.winner==null&&(n(s.passes)>0||s.trump!=null||n(s.round)>1||list(s.trick).length>0);
  case 'farkle':return s.winner==null&&(n(s.round)>1||nonzero(s.score)||list(s.dice).length>0||n(s.unbanked)>0);
  case 'freecell-solitaire':return n(s.moves)>0&&list(s.foundations).reduce<number>((total,p)=>total+list(p).length,0)<52;
  // With points, a game goes on until it has a winner, also between rounds.
  case 'gin-rummy':return nonzero(s.scores)&&ginWinner(s as GinState)===null||s.winner==null&&(s.phase==='discard'||s.phase==='draw'&&(s.turn===1||(Array.isArray(s.stock)&&s.stock.length<31)||list(s.discard).length>1||s.message==='Next player draws.'));
  case 'go-fish':return s.phase!=='done'&&n(s.round)>1; // a book can be dealt
  case 'hearts':return s.stage!=='game-over'&&(n(s.round)>1||list(s.trick).length>0||list(list(s.hands)[0]).length<13||list(s.taken).some(p=>list(p).length>0));
  case 'mancala':return s.winner==null&&(list(s.pits).length===14&&list(s.pits).some((p,i)=>n(p)!==([4,4,4,4,4,4,0,4,4,4,4,4,4,0][i])));
  case 'reversi':return s.winner==null&&list(s.board).filter(Boolean).length>4;
  case 'solitaire':return (s.started===true||n(s.moves)>0)&&!completeCards(s.foundations);
  case 'spades':return s.stage!=='game-over'&&(n(s.handNumber)>1||n(s.trickNumber)>0||list(s.trick).length>0||list(s.bids).some(x=>x!==null));
  case 'spider-solitaire':return n(s.moves)>0&&n(s.completed)<8&&s.resigned!==true;
  case 'sudoku':return s.won!==true&&(list(s.board).some((v,i)=>v!==list(s.puzzle)[i])||list(s.notes).some(p=>list(p).length>0)||n(s.hints)>0);
  case 'sum-logic':return s.won!==true&&!sumLogicLost({won:s.won===true,mistakes:n(s.mistakes)},sumLogicChallenge)&&(list(s.marks).some(x=>n(x)!==0)||n(s.hints)>0);
  // With points, a game goes on until it has a winner, also between rounds.
  case 'tonk':return nonzero(s.scores)&&tonkWinner(s as TonkState)===null||s.phase==='action'||(s.phase==='draw'&&(s.started===true||s.turn===1||
    (Array.isArray(s.deck)&&s.deck.length!==41)||list(s.discard).length>1||
    list(s.melds).some(p=>list(p).length>0)||
    (s.started===undefined&&typeof s.message==='string'&&s.message!=='Draw from the deck or discard pile.')));
  // A points game with points goes on until it has a winner, also between rounds.
  case 'uno':return nonzero(obj(s.game).scores)&&unoWinner({...s,winner:s.winner??null} as UnoState)===null||s.winner==null&&(list(s.discard).length>1||list(list(s.hands)[0]).length!==7);
  case 'wordle':return !isWordFinished(s)&&(list(s.guesses).length>0||typeof s.input==='string'&&s.input.length>0);
  case 'yahtzee':return s.finished!==true&&(n(s.rolls)>0||Object.keys(obj(s.scores)).length>0);
  default:return false;
 }
}
function isWordFinished(s:Save){return list(s.guesses).includes(s.answer)||list(s.guesses).length>=6}
export function inProgressSlugs(storage:Pick<Storage,'getItem'>,slugs:string[],sumLogicChallenge=false):string[]{return slugs.filter(slug=>{const key=saveStorageKey(slug);if(!key)return false;try{const raw=storage.getItem(key);return raw!==null&&hasGameInProgress(slug,JSON.parse(raw),sumLogicChallenge)}catch{return false}})}
