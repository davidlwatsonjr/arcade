import {decide,type Level} from './computer';
import type {State} from './engine';
export type Question={state:State;level:Level};
self.onmessage=(event:MessageEvent<Question>)=>self.postMessage(decide(event.data.state,event.data.level));
