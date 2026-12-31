import {computerMove,restoreChess,type Level} from './engine';
export type Question={fen:string;history:string[];level:Level};
self.onmessage=(event:MessageEvent<Question>)=>{
  const {fen,history,level}=event.data;
  self.postMessage(computerMove(restoreChess(fen,history),level)?.san);
};
