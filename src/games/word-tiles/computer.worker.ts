import {computerMove,type State} from '../../../server/src/word-tiles/engine.mjs';
self.onmessage=(event:MessageEvent<State&{difficulty:'easy'|'normal'|'hard'}>)=>self.postMessage(computerMove(event.data,event.data.difficulty));
