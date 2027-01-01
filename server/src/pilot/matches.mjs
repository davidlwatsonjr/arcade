import {normalizeDisplayName} from '../social-profile.js';
import { randomUUID, createHash } from 'node:crypto';
import { openingBoard, playReversi } from './reversi.mjs';
import { hiddenView, playHiddenRound } from './hidden-rounds.mjs';
import { games, isOriginal, rulesFor } from './games.mjs';
import { actsFromEarlierRevision, alreadyContinued, canAct, deal, gameView, playAction, publicMatch, secureRandom, validAction } from './registry-match.mjs';

import {start as startTiles,playerView,play as playTiles} from '../word-tiles/engine.mjs';
export const digest = value => createHash('sha256').update(value).digest('hex');
export function reject(status, message) { throw Object.assign(new Error(message), { status }); }
const day = 86400000;
export const invitationExpired = match => Date.now() >= (match.invitationExpires ?? match.created + 2 * day);

export function rematchId(id) {
  return digest('rematch:' + id).slice(0, 32)
    .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/, '$1-$2-$3-$4-$5');
}

export function listMatches(matches, uid) {
  const ids = new Set(matches.map(match => match.id));
  return matches.filter(match => !match.hiddenFor?.includes(uid)).map(match => ({
    ...summary(match, uid),
    rematchStarted: match.outcome !== null && match.seats.length === 2 && match.seats.every(Boolean) && ids.has(rematchId(match.id)),
  }));
}
export function newMatch(game, uid, name, invite) {
  if (!games.has(game)) reject(400,'Choose a supported game.');
  const match = { id: randomUUID(), game, host: uid, seats: [uid], names: [seatName(uid,name)], invite: digest(invite), turn: 1, outcome: null,
    revision: 0, receipts: [], created: Date.now(), updated: Date.now() };
  // Later games are dealt when the second player is seated.
  if (rulesFor(game)) return match;
  const width = game === 'reversi' ? 8 : game === 'connect-four' ? 7 : 3;
  return { ...match, width, ...(game==='word-tiles'?{tileState:JSON.stringify(startTiles(secureRandom))}:{}), board: game === 'reversi' ? openingBoard() : Array(width === 7 ? 42 : 9).fill(0),
    turn: game === 'rock-paper-scissors' ? 0 : 1 };
}
function seatName(uid,value) {
  if(uid.startsWith('account-')) {
    const name=normalizeDisplayName(value);
    if(!name)reject(400,'Invalid account display name.');
    return name;
  }
  return nickname(value);
}
function nickname(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 32) reject(400,'Enter a name of 1–32 characters.');
  return value.trim();
}
export function recordMatchEvent(match, actor, type) {
  const event = { revision: match.revision, actor, type, at: match.updated };
  match.events = [...(match.events ?? []).slice(-15), event];
}

// New matches record their host independently of seat order. Legacy joined
// matches retain the consumed invitation; rematches retain their creator event
// while it is available. Never guess the host for ambiguous legacy rematches.
export function matchHost(match) {
  return match.host ?? (match.closedInvite || match.seats.length===1 ? match.seats[0]
    : match.events?.find(event=>event.type==='rematch')?.actor);
}
export function canReinvite(match,uid) {
  if (matchHost(match)!==uid || !match.seats.includes(uid) || match.seats.length!==2 ||
      match.outcome!==null || Date.now()-match.updated>30*day ||
      !games.has(match.game)) return false;
  const other=match.seats[1-match.seats.indexOf(uid)];
  return match.replacement ? other===null&&match.replacement.seat===2-match.seats.indexOf(uid)
    : typeof other==='string'&&other.startsWith('guest-');
}

// A single Match, with the game state this seat may see.
export function view(match, uid) {
  return {...summary(match, uid), ...gameView(match, match.seats.indexOf(uid) + 1)};
}
// Match lists use this: later games keep their state out of it.
function summary(match, uid) {
  const seat = match.seats.indexOf(uid) + 1;
  if (!seat) reject(404,'Match unavailable.');
  const {replacement,seatTransfers,events,readThrough} = match;
  const notifications = (events ?? [])
    .filter(event => event.actor !== uid && event.revision > (readThrough?.[uid] ?? -1))
    .map(({ revision, type, at }) => ({ revision, type, at }));
  return {...(isOriginal(match.game) ? originalView(match, uid, seat) : {...publicMatch(match), canAct:canAct(match,seat)}), seat, notifications,
    canReinvite:canReinvite(match,uid),
    ...(replacement?{replacementPending:{seat:replacement.seat,expires:replacement.expires}}:{}),
    ...(seatTransfers?.length?{lastSeatTransfer:{seat:seatTransfers.at(-1).seat,at:seatTransfers.at(-1).at}}:{})};
}
function originalView(match, uid, seat) {
  const {host,seats,invite,closedInvite,invitationCipher,replacement,seatTransfers,receipts,hiddenFor,events,readThrough,secretWord,guesses,choices,tileState,tileDrafts,...publicState} = match;
  return {...publicState, ...hiddenView(match, seat), ...(tileState?{wordTiles:{...playerView(JSON.parse(tileState),seat),draft:tileDrafts?.[uid]?.revision===match.revision?tileDrafts[uid].placements:[]}}:{})};
}
export function change(m, uid, action) {
  const seat = m.seats.indexOf(uid) + 1;
  // Uncommitted tiles are private to the player's identity and are not turns.
  // They keep the same match revision, so previews never alert the opponent.
  if (action.type === 'draft') {
    if (!seat) reject(404,'Match unavailable.');
    if (m.game!=='word-tiles'||m.outcome!==null||m.turn!==seat||m.seats.length!==2||
        !m.seats.every(Boolean)||m.replacement||action.revision!==m.revision)
      reject(409,'Match changed. Review the latest board.');
    const tiles=JSON.parse(m.tileState),rack=tiles.racks[seat-1],placements=action.placements;
    if(!Array.isArray(placements)||placements.length>7)reject(400,'Invalid draft.');
    const slots=new Set(),cells=new Set();
    for(const p of placements){
      if(!p||!Number.isInteger(p.slot)||p.slot<0||p.slot>=rack.length||slots.has(p.slot)||
        !Number.isInteger(p.cell)||p.cell<0||p.cell>=tiles.board.length||tiles.board[p.cell]||cells.has(p.cell)||
        typeof p.letter!=='string'||!/^[A-Z]$/.test(p.letter)||
        (rack[p.slot]!=='?'&&rack[p.slot]!==p.letter))reject(400,'Invalid draft.');
      slots.add(p.slot);cells.add(p.cell);
    }
    m.tileDrafts={...(m.tileDrafts??{}),[uid]:{revision:m.revision,placements}};
    return m;
  }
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
    if (m.replacement && typeof action.invite==='string' && digest(action.invite)===m.replacement.invite) {
      if(seat)reject(409,'You already have a seat in this match.');
      if(m.outcome!==null||m.seats[m.replacement.seat-1]!==null)reject(404,'Invitation unavailable.');
      if(Date.now()>=m.replacement.expires)reject(410,'This re-invitation expired. Ask the host for a new one.');
      const name=seatName(uid,action.name), replacement=m.replacement;
      m.seats[replacement.seat-1]=uid; m.names[replacement.seat-1]=name;
      m.seatTransfers=[...(m.seatTransfers??[]).slice(-14),{seat:replacement.seat,previous:replacement.previous,next:uid,at:Date.now()}];
      m.readThrough={...m.readThrough,[uid]:m.revision};
      m.hiddenFor=(m.hiddenFor??[]).filter(identity=>identity!==uid);
      delete m.replacement;
      m.revision++;m.updated=Date.now();recordMatchEvent(m,uid,'seat-rejoined');
      return m;
    }
    if (seat) return m;
    // Only disclose a reason to someone with the actual invitation.
    const supplied = typeof action.invite === 'string' && digest(action.invite);
    if (!supplied || (supplied !== m.invite && supplied !== m.closedInvite)) {
      reject(404, 'Check the full invitation link or ask the host for a new one.');
    }
    if (m.seats.length === 2) reject(409, 'This seat is taken. If you joined earlier, use the same browser or account.');
    if (m.outcome !== null || !m.invite) reject(404, 'The host cancelled this invitation. Ask for a new one.');
    if (invitationExpired(m)) reject(410, 'This invitation expired after 48 hours. Ask the host for a new one.');
    if (!games.has(m.game)) reject(409, 'This game is unavailable right now. Try again later.');
    m.closedInvite = m.invite;
    m.names.push(seatName(uid,action.name)); m.seats.push(uid); m.invite = null; delete m.invitationCipher;
    deal(m, m.revision + 1);
    event = m.outcome === null ? 'joined' : 'finished';
  } else {
    if (!seat) reject(404,'Match unavailable.');
    if (!/^[a-f0-9-]{36}$/.test(action.actionId ?? '')) reject(400,'Invalid move ID.');
    if (m.receipts.includes(uid + ':' + action.actionId)) return m;
    if (action.type === 'remove' && m.hiddenFor?.includes(uid)) return m;
    const rules = rulesFor(m.game);
    if (action.type === 'move') {
      if (!games.has(m.game)) reject(409, 'This game is unavailable right now. Try again later.');
      if (rules && !validAction(m, action.target)) reject(400, 'Invalid move.');
      if (rules && alreadyContinued(m, action.target)) return m;
    }
    const simultaneousChoice = m.game === 'rock-paper-scissors' && action.type === 'move' &&
      Object.keys(m.choices ?? {}).length === 1 && m.choices[seat] === undefined &&
      action.revision === m.revision - 1;
    if (action.revision !== m.revision && !simultaneousChoice &&
        !(action.type === 'move' && actsFromEarlierRevision(m, seat, action.revision))) reject(409,'Match changed. Review the latest board.');
    if (action.type === 'remove') {
      if (m.outcome === null) {
        if (action.confirmActive !== true) reject(409, 'Confirm that you want to end this match.');
        m.outcome = m.seats.length === 1 || m.replacement ? 'cancelled' : 3 - seat;
        delete m.replacement;
        if (m.invite) m.closedInvite = m.invite;
        m.invite = null; delete m.invitationCipher;
        m.updated = Date.now();
        if (m.seats.every(Boolean) && m.seats.length === 2) {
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
      m.outcome = m.seats.length === 1 || m.replacement ? 'cancelled' : 3-seat;
      delete m.replacement;
      if (m.invite) { m.closedInvite = m.invite; m.invite = null; delete m.invitationCipher; }
      if (m.seats.every(Boolean) && m.seats.length === 2) {
        m.finishReason = 'resigned';
        event = 'resigned';
      }
    }
    else {
      if (m.replacement) reject(409,'Wait for the re-invited guest to join.');
      if (action.type !== 'move' || m.seats.length !== 2 || !m.seats.every(Boolean) || (m.turn !== 0 && seat !== m.turn)) reject(409,'Wait for your turn.');
      let notify = true;
      if (rules) {
        const played = playAction(m, seat, action.target);
        if (!played) reject(409, 'That move is unavailable.');
        notify = played.notify;
      } else if (m.game === 'hangman' || m.game === 'rock-paper-scissors') {
        if (!playHiddenRound(m, seat, action.target)) reject(409, 'That move is unavailable.');
      } else if (m.game === 'word-tiles') {
        const next=playTiles(JSON.parse(m.tileState),action.target,secureRandom);
        if(!next)reject(409,'That move is unavailable.');
        m.tileState=JSON.stringify(next);m.turn=next.turn;m.outcome=next.outcome;
        if(next.outcome!==null)m.finishReason='played';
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
      if (notify) event = m.outcome === null ? 'moved' : 'finished';
    }
    m.receipts.push(uid + ':' + action.actionId);
  }
  m.revision++; m.updated=Date.now();
  if (event) recordMatchEvent(m, uid, event);
  return m;
}
