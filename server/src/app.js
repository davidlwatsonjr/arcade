import { createServer } from 'node:http';
import {suggestedDisplayName,validateDisplayNameRequest} from './social-profile.js';
import { HttpError, MAX_BODY_BYTES, MAX_SAVE_BYTES, parseRevision, validSaveKey, validateSaveRequest } from './contracts.js';

function send(res, status, payload, headers={}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {'content-type':'application/json; charset=utf-8','cache-control':'no-store', 'x-content-type-options':'nosniff', ...headers});
  res.end(body);
}

async function readJson(req, limit) {
  const length = Number(req.headers['content-length']);
  if (Number.isFinite(length) && length > limit) throw new HttpError(413,'body_too_large','Request is too large');
  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json'))
    throw new HttpError(415,'unsupported_media_type','Content-Type must be application/json');
  let total = 0;
  const chunks=[];
  for await (const chunk of req) {
    total += chunk.length;
    if (total > limit) throw new HttpError(413,'body_too_large','Request is too large');
    chunks.push(chunk);
  }
  if (!total) throw new HttpError(400,'missing_body','JSON body is required');
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { throw new HttpError(400,'invalid_json','Malformed JSON'); }
}

/**
 * @param {{ verifyToken:(token:string)=>Promise<{uid:string}>, store:{get:(uid:string,key:string)=>Promise<unknown>, list:(uid:string)=>Promise<unknown>, put:(uid:string,key:string,request:object)=>Promise<unknown>, delete:(uid:string,key:string,revision:number)=>Promise<unknown>}, allowedOrigins?:string[], maxSaveBytes?:number, buildSha?:string }} dependencies
 */
export function createApp({verifyToken, verifyProfileToken=verifyToken, store, socialProfileStore, friends, pilot, allowedOrigins=['https://arcade.davidlwatsonjr.com'], maxSaveBytes=MAX_SAVE_BYTES, buildSha}) {
  const origins = new Set(allowedOrigins.map(x=>x.trim()).filter(Boolean));
  const server = createServer(async (req,res)=>{
    if (pilot && req.url?.startsWith('/v1/pilot/')) return pilot(req,res);
    const requestOrigin = req.headers.origin;
    const allowed = !requestOrigin || origins.has(requestOrigin);
    if (requestOrigin && allowed) {
      res.setHeader('access-control-allow-origin',requestOrigin);
      res.setHeader('vary','Origin');
      res.setHeader('access-control-allow-methods','GET,PUT,POST,DELETE,OPTIONS');
      res.setHeader('access-control-allow-headers','Authorization,Content-Type');
      res.setHeader('access-control-max-age','600');
    }
    res.setHeader('x-frame-options','DENY');
    res.setHeader('referrer-policy','no-referrer');
    try {
      if (!allowed) throw new HttpError(403,'origin_not_allowed','Origin is not allowed');
      if (req.method==='OPTIONS') { res.writeHead(204);res.end();return; }
      const url=new URL(req.url||'/', 'http://localhost');
      if (['/healthz','/v1/health'].includes(url.pathname) && req.method==='GET') return send(res,200,{status:'ok',service:'arcade-api'});
      const path=url.pathname;
      if(path==='/v1/version'){
        if(req.method!=='GET') throw new HttpError(405,'method_not_allowed','Unsupported method');
        if(typeof buildSha!=='string'||buildSha.length!==40||!/^[a-f0-9]{40}$/.test(buildSha)) throw new HttpError(503,'build_unavailable','API build identity is unavailable');
        return send(res,200,{build:buildSha});
      }
      const displayNameRoute=path==='/v1/profile/display-name'&&Boolean(socialProfileStore);
      const friendsRoute=(path==='/v1/friends'||path.startsWith('/v1/friends/'))&&Boolean(friends);
      if (!displayNameRoute && !friendsRoute && !(path==='/v1/saves' || /^\/v1\/saves\/[^/]+$/.test(path)))
        throw new HttpError(404,'not_found','Endpoint not found');
      const bearer=req.headers.authorization?.match(/^Bearer ([A-Za-z0-9_.-]+)$/);
      if (!bearer) throw new HttpError(401,'unauthorized','A Firebase ID token is required');
      if(friendsRoute)return send(res,200,await friends.handle({method:req.method,path,token:bearer[1],body:()=>readJson(req,2048)}));
      let identity;
      try { identity=await (displayNameRoute?verifyProfileToken:verifyToken)(bearer[1]); }
      catch (error) {
        // Revocation checking needs an Admin user lookup. Never fall back to save verification.
        if(displayNameRoute && ['auth/insufficient-permission','auth/internal-error','app/network-error','app/invalid-credential'].includes(error?.code)){
          console.error('Profile verification failed',error.code);
          throw new HttpError(503,'verification_unavailable','Account verification unavailable');
        }
        throw new HttpError(401,'unauthorized','Invalid or expired Firebase ID token');
      }
      const uid=identity?.uid;
      if (typeof uid!=='string' || !uid || uid.length>128) throw new HttpError(401,'unauthorized','Invalid user identity');
      if (displayNameRoute) {
        if(identity.firebase?.sign_in_provider==='anonymous')throw new HttpError(401,'unauthorized','A signed-in account is required');
        if(req.method==='GET')return send(res,200,await socialProfileStore.get(uid)??{displayName:suggestedDisplayName(identity),revision:0});
        if(req.method==='PUT')return send(res,200,await socialProfileStore.put(uid,validateDisplayNameRequest(await readJson(req,2048))));
        throw new HttpError(405,'method_not_allowed','Unsupported method');
      }
      if (path==='/v1/saves') {
        if (req.method!=='GET') throw new HttpError(405,'method_not_allowed','Unsupported method');
        return send(res,200,{saves:await store.list(uid)});
      }
      const key=decodeURIComponent(path.slice('/v1/saves/'.length));
      if (!validSaveKey(key)) throw new HttpError(400,'invalid_save_key','Invalid save key');
      if (req.method==='GET') {
        const item=await store.get(uid,key);
        if (!item) throw new HttpError(404,'save_not_found','Save does not exist');
        return send(res,200,{key,...item});
      }
      if (req.method==='PUT') return send(res,200,{key,...await store.put(uid,key,validateSaveRequest(await readJson(req,MAX_BODY_BYTES),maxSaveBytes))});
      if (req.method==='DELETE') {
        const body=await readJson(req,MAX_BODY_BYTES);
        return send(res,200,{key,...await store.delete(uid,key,parseRevision(body?.baseRevision))});
      }
      throw new HttpError(405,'method_not_allowed','Unsupported method');
    } catch(error) {
      if (res.headersSent) return;
      if (error instanceof HttpError) return send(res,error.status,{error:error.code,message:error.message});
      if(error?.code==='revision_conflict') return send(res,409,{error:'revision_conflict',message:'This save has changed on another device',revision:error.revision});
      console.error('arcade-api request error', {code:error?.code||'internal_error'});
      return send(res,500,{error:'internal_error',message:'Request failed'});
    }
  });
  server.requestTimeout=15_000;
  server.headersTimeout=20_000;
  return server;
}
