import {aiColumn, type Grid, type Level} from './engine';
export type Question = {board: Grid; level: Level};
self.onmessage = (event: MessageEvent<Question>) => self.postMessage(aiColumn(event.data.board, event.data.level));
