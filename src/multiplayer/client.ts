import type { User } from 'firebase/auth';
import { matchApiUrl } from '../cloud/config';

export type MatchNotification = {
  revision: number;
  type: 'joined' | 'moved' | 'finished' | 'resigned' | 'rematch' | 'seat-invited' | 'seat-rejoined';
  at: number;
};

import type { PlayerView } from '../../server/src/word-tiles/engine.mjs';
export type Match = {wordTiles?:PlayerView;id:string; game:string; board:number[]; names:string[]; width:number; turn:number; seat:number; revision:number; outcome:number|'draw'|'cancelled'|null; updated:number; created?:number; invitationExpires?:number; invite?:string; finishReason?:'played'|'resigned'; rematchStarted?:boolean; word?:string; guesses?:string[]; choice?:number|null; revealedChoices?:Record<number,number>|null; opponentChosen?:boolean; notifications?:MatchNotification[]; canReinvite?:boolean; replacementPending?:{seat:number;expires:number}; lastSeatTransfer?:{seat:number;at:number}};
export const titles:Record<string,string>={'tic-tac-toe':'Tic-Tac-Toe','connect-four':'Connect Four',reversi:'Reversi',hangman:'Hangman','word-tiles':'Word Tiles','rock-paper-scissors':'Rock, Paper, Scissors'};
const guestKey = 'arcade:match-guest';

export function hasMatchIdentity(user: User | null) {
  return Boolean(user || localStorage.getItem(guestKey));
}

function guest(){
  let key=localStorage.getItem(guestKey);
  if(!key){key=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');localStorage.setItem(guestKey,key);}
  return key;
}
export const unavailable = 'Multiplayer is currently unavailable. Please try again later.';

export class MatchRequestError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

export async function requestMatches(
  user: User | null,
  path: string,
  body?: object,
  revision?: number,
  signal?: AbortSignal,
) {
  return requestPilot(user, '/matches' + path, body, revision, signal);
}

export async function configurePush(user: User | null, type: 'enable' | 'disable', token: string) {
  await requestPilot(user, '/push', { type, token });
}

async function requestPilot(user: User | null, path: string, body?: object, revision?: number, signal?: AbortSignal) {
  const authorization = user ? 'Bearer ' + await user.getIdToken() : 'Guest ' + guest();
  const response = await fetch(matchApiUrl + path, {
    method: body ? 'POST' : 'GET',
    cache:'no-store',
    headers: {
      Authorization: authorization,
      ...(revision !== undefined && { 'If-None-Match': String(revision) }),
      ...(body && { 'Content-Type': 'application/json' }),
    },
    body: body && JSON.stringify(body),
    signal: signal ?? AbortSignal.timeout(10000),
  });
  const data = await response.json();
  if (!response.ok) throw new MatchRequestError(data.error === 'not_found' ? unavailable : data.error, response.status);
  return data;
}

// Keep the private token out of synced profiles and match lists. The creating
// browser retains it for guests and for legacy-account migration.
export async function recoverMatchInvitation(user:User,id:string,replace:boolean,signal:AbortSignal):Promise<string>{
  const original=localStorage.getItem('arcade:invite:'+id);
  const result=await requestMatches(user,'/'+id+'/invitation',{...(original?{original}:{}),...(replace?{replace:true}:{})},undefined,signal);
  if(typeof result.invite!=='string'||!/^[a-f0-9]{48}$/.test(result.invite))throw new Error('Invitation link unavailable. Try again.');
  if(!signal.aborted)localStorage.removeItem('arcade:invite:'+id);
  return result.invite;
}

export async function createMatch(user:User|null,game:string,name:string):Promise<Match>{
  if(!user)localStorage.setItem('arcade:match-name',name);
  const match:Match=await requestMatches(user,'',{game,name});
  if(match.invite)localStorage.setItem('arcade:invite:'+match.id,match.invite);
  return match;
}


export async function matchReinvitation(user:User|null,match:Match,type:'issue'|'recover',signal?:AbortSignal):Promise<{invite:string;match:Match}> {
  const result=await requestMatches(user,'/'+match.id+'/reinvitation',type==='issue'?{type,confirm:true,revision:match.revision}:{type},undefined,signal);
  if(typeof result.invite!=='string'||!/^[a-f0-9]{48}$/.test(result.invite)||result.match?.id!==match.id||!result.match.replacementPending)
    throw new Error('Re-invitation link unavailable. Try again.');
  return result;
}


export async function renewMatchInvitation(user:User|null,match:Match):Promise<Match>{
  if(match.replacementPending)return (await matchReinvitation(user,match,'issue')).match;
  const result=await requestMatches(user,'/'+match.id+'/invitation',{renew:true,revision:match.revision});
  if(typeof result.invite!=='string'||!/^[a-f0-9]{48}$/.test(result.invite)||result.match?.id!==match.id||!result.match.invitationExpires)
    throw new Error('Could not create a new invitation. Try again.');
  if(!user)localStorage.setItem('arcade:invite:'+match.id,result.invite);
  return result.match;
}

export async function removeInvitation(user:User|null,match:Match):Promise<void>{
  await requestMatches(user,'/'+match.id,{type:'remove',revision:match.revision,actionId:crypto.randomUUID(),confirmActive:true});
  localStorage.removeItem('arcade:invite:'+match.id);
}
