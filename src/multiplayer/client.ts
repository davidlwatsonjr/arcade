import type { User } from 'firebase/auth';
import { matchApiUrl } from '../cloud/config';

export type MatchNotification = {
  revision: number;
  type: 'joined' | 'moved' | 'finished' | 'resigned' | 'rematch';
  at: number;
};

export type Match = {id:string; game:string; board:number[]; names:string[]; width:number; turn:number; seat:number; revision:number; outcome:number|'draw'|'cancelled'|null; updated:number; invite?:string; finishReason?:'played'|'resigned'; rematchStarted?:boolean; word?:string; guesses?:string[]; choice?:number|null; revealedChoices?:Record<number,number>|null; notifications?:MatchNotification[]};
export const titles:Record<string,string>={'tic-tac-toe':'Tic-Tac-Toe','connect-four':'Connect Four',reversi:'Reversi',hangman:'Hangman','rock-paper-scissors':'Rock, Paper, Scissors'};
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

// The server returns the private token only when creating the match; never put it
// in a synced profile or match list. Subsequent sharing uses the original browser.
export async function createMatch(user:User|null,game:string,name:string):Promise<Match>{
  if(!user)localStorage.setItem('arcade:match-name',name);
  const match:Match=await requestMatches(user,'',{game,name});
  if(match.invite)localStorage.setItem('arcade:invite:'+match.id,match.invite);
  return match;
}
