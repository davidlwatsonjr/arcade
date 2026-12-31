import {choose, type Level} from './engine';
export type Question = {board: number[]; level: Level};
self.onmessage = (event: MessageEvent<Question>) => self.postMessage(choose(event.data.board, event.data.level));
