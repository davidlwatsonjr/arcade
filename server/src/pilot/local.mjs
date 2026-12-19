import {createServer} from 'node:http';
import {EventEmitter} from 'node:events';
import {matchHandler} from './server.mjs';
import {reject} from './matches.mjs';
import {invitationCrypto} from './invitations.mjs';

  const {DatabaseSync}=await import('node:sqlite');
  const db=new DatabaseSync(process.env.PILOT_DB??'pilot.sqlite');
  db.exec('CREATE TABLE IF NOT EXISTS matches(id TEXT PRIMARY KEY, data TEXT NOT NULL)');
  const get=id=>{const row=db.prepare('SELECT data FROM matches WHERE id=?').get(id);if(!row)reject(404,'Match unavailable.');return JSON.parse(row.data);};
  const events=new EventEmitter();
  const store={get,watch:(id,next)=>{events.on(id,next);queueMicrotask(()=>next(get(id)));return ()=>events.off(id,next);},list:uid=>db.prepare('SELECT data FROM matches').all().map(r=>JSON.parse(r.data)).filter(m=>m.seats.includes(uid)),
    rematch:m=>{db.prepare('INSERT OR IGNORE INTO matches VALUES(?,?)').run(m.id,JSON.stringify(m));return get(m.id);},
    create:m=>db.prepare('INSERT INTO matches VALUES(?,?)').run(m.id,JSON.stringify(m)),
    update:(id,change)=>{const m=change(get(id));db.prepare('UPDATE matches SET data=? WHERE id=?').run(JSON.stringify(m),id);events.emit(id,m);return m;}};

createServer(matchHandler(store,process.env.PILOT_ORIGIN??'http://localhost:5173',undefined,undefined,process.env.ARCADE_INVITE_KEY?invitationCrypto(process.env.ARCADE_INVITE_KEY):undefined))
  .listen(Number(process.env.PORT??8080),'127.0.0.1');
