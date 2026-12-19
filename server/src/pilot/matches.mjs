import { randomUUID, createHash } from 'node:crypto';
import { openingBoard, playReversi } from './reversi.mjs';
import { hiddenView, playHiddenRound } from './hidden-rounds.mjs';

export const digest = value => createHash('sha256').update(value).digest('hex');
export function reject(status, message) { throw Object.assign(new Error(message), { status }); }
const day = 86400000;
export const invitationExpired = match => Date.now() - match.created > 2 * day;

export function rematchId(id) {
  return digest('rematch:' + id).slice(0, 32)
    .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
}

export function listMatches(matches, uid) {
  const ids = new Set(matches.map(match => match.id));
  return matches.filter(match => !match.hiddenFor?.includes(uid)).map(match => ({
    ...view(match, uid),
    rematchStarted: match.outcome !== null && match.seats.length === 2 && ids.has(rematchId(match.id)),
  }));
}
export function newMatch(game, uid, name, invite) {
  if (!['tic-tac-toe','connect-four','reversi','hangman','rock-paper-scissors'].includes(game)) reject(400,'Choose a supported game.');
  const width = game === 'reversi' ? 8 : game === 'connect-four' ? 7 : 3;
  return { id: randomUUID(), game, width, board: game === 'reversi' ? openingBoard() : Array(width === 7 ? 42 : 9).fill(0),
    seats: [uid], names: [nickname(name)], invite: digest(invite), turn: game === 'rock-paper-scissors' ? 0 : 1, outcome: null,
    revision: 0, receipts: [], created: Date.now(), updated: Date.now() };
}
function nickname(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 32) reject(400,'Enter a name of 1–32 characters.');
  return value.trim();
}
export function recordMatchEvent(match, actor, type) {
  const event = { revision: match.revision, actor, type, at: match.updated };
  match.events = [...(match.events ?? []).slice(-15), event];
}

export function view(match, uid) {
  const seat = match.seats.indexOf(uid) + 1;
  if (!seat) reject(404,'Match unavailable.');
  const {seats,invite,closedInvite,invitationCipher,receipts,hiddenFor,events,readThrough,secretWord,guesses,choices,...publicState} = match;
  const notifications = (events ?? [])
    .filter(event => event.actor !== uid && event.revision > (readThrough?.[uid] ?? -1))
    .map(({ revision, type, at }) => ({ revision, type, at }));
  return {...publicState, ...hiddenView(match, seat), seat, notifications};
}
export function change(m, uid, action) {
  const seat = m.seats.indexOf(uid) + 1;
  if (action.type === 'markRead') {
    if (!seat) reject(404, 'Match unavailable.');
    if (!Number.isInteger(action.through) || action.through < 0 || action.through > m.revision) {
      reject(400, 'Invalid notification revision.');
    }
    if (action.through > (m.readThrough?.[uid] ?? -1)) {
      m.readThrough = { ...m.readThrough, [uid]: action.through };
    }
    return m;
  }
  let event;
  if (action.type === 'join') {
    if (seat) return m;
    // Only disclose a reason to someone with the actual invitation.
    const supplied = typeof action.invite === 'string' && digest(action.invite);
    if (!supplied || (supplied !== m.invite && supplied !== m.closedInvite)) {
      reject(404, 'Check the full invitation link or ask the host for a new one.');
    }
    if (m.seats.length === 2) reject(409, 'This seat is taken. If you joined earlier, use the same browser or account.');
    if (m.outcome !== null || !m.invite) reject(404, 'The host cancelled this invitation. Ask for a new one.');
    if (invitationExpired(m)) reject(410, 'This invitation expired after 48 hours. Ask the host for a new one.');
    m.closedInvite = m.invite;
    m.names.push(nickname(action.name)); m.seats.push(uid); m.invite = null; delete m.invitationCipher;
    event = 'joined';
  } else {
    if (!seat) reject(404,'Match unavailable.');
    if (!/^[a-f0-9-]{36}$/.test(action.actionId ?? '')) reject(400,'Invalid move ID.');
    if (m.receipts.includes(uid + ':' + action.actionId)) return m;
    if (action.type === 'remove' && m.hiddenFor?.includes(uid)) return m;
    const simultaneousChoice = m.game === 'rock-paper-scissors' && action.type === 'move' &&
      Object.keys(m.choices ?? {}).length === 1 && m.choices[seat] === undefined &&
      action.revision === m.revision - 1;
    if (action.revision !== m.revision && !simultaneousChoice) reject(409,'Match changed. Review the latest board.');
    if (action.type === 'remove') {
      if (m.outcome === null) {
        if (action.confirmActive !== true) reject(409, 'Confirm that you want to end this match.');
        m.outcome = m.seats.length === 1 ? 'cancelled' : 3 - seat;
        if (m.invite) m.closedInvite = m.invite;
        m.invite = null; delete m.invitationCipher;
        m.updated = Date.now();
        if (m.seats.length === 2) {
          m.finishReason = 'resigned';
          event = 'resigned';
        }
      }
      (m.hiddenFor ??= []).push(uid);
      m.receipts.push(uid + ':' + action.actionId);
      m.revision++;
      if (event) recordMatchEvent(m, uid, event);
      return m;
    }
    if (m.outcome !== null || Date.now()-m.updated > 30*day) reject(409,'This match has ended.');
    if (action.type === 'resign') {
      m.outcome = m.seats.length === 1 ? 'cancelled' : 3-seat;
      if (m.invite) { m.closedInvite = m.invite; m.invite = null; delete m.invitationCipher; }
      if (m.seats.length === 2) {
        m.finishReason = 'resigned';
        event = 'resigned';
      }
    }
    else {
      if (action.type !== 'move' || m.seats.length !== 2 || (m.turn !== 0 && seat !== m.turn)) reject(409,'Wait for your turn.');
      if (m.game === 'hangman' || m.game === 'rock-paper-scissors') {
        if (!playHiddenRound(m, seat, action.target)) reject(409, 'That move is unavailable.');
      } else if (m.game === 'reversi') {
        if (!playReversi(m, action.target, seat)) reject(409, 'That move is unavailable.');
      } else {
        const w=m.width, target=action.target;
        if (!Number.isInteger(target) || target<0 || target >= (w===3 ? 9 : w)) reject(400,'Invalid move.');
        let cell=target;
        if(w===7) while(cell+w<m.board.length && !m.board[cell+w]) cell+=w;
        if(m.board[cell]) reject(409,'That move is unavailable.');
        m.board[cell]=seat;
        for(const [dx,dy] of [[1,0],[0,1],[1,1],[1,-1]]) {
          let run=1;
          for(const sign of [-1,1]) {
            let x=cell%w+dx*sign,y=Math.floor(cell/w)+dy*sign;
            while(x>=0 && x<w && y>=0 && y<m.board.length/w && m.board[y*w+x]===seat){
              run++; x+=dx*sign; y+=dy*sign;
            }
          }
          if(run >= (w===3 ? 3 : 4)) m.outcome=seat;
        }
        if(m.outcome===null && m.board.every(Boolean)) m.outcome='draw';
        m.turn=3-seat;
      }
      event = m.outcome === null ? 'moved' : 'finished';
    }
    m.receipts.push(uid + ':' + action.actionId);
  }
  m.revision++; m.updated=Date.now();
  if (event) recordMatchEvent(m, uid, event);
  return m;
}
