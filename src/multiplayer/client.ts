import type { User } from 'firebase/auth';

export type Match = {id:string; game:string; board:number[]; names:string[]; width:number; turn:number; seat:number; revision:number; outcome:number|'draw'|'cancelled'|null; updated:number; invite?:string; rematchStarted?:boolean};
export const titles:Record<string,string>={'tic-tac-toe':'Tic-Tac-Toe','connect-four':'Connect Four'};
const endpoint=import.meta.env.VITE_ARCADE_MATCH_API_URL;
function guest(){
  let key=localStorage.getItem('arcade:match-guest');
  if(!key){key=Array.from(crypto.getRandomValues(new Uint8Array(32)),n=>n.toString(16).padStart(2,'0')).join('');localStorage.setItem('arcade:match-guest',key);}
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
  const authorization = user ? 'Bearer ' + await user.getIdToken() : 'Guest ' + guest();
  const response = await fetch(endpoint + '/matches' + path, {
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
