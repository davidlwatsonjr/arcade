import {matchHandler} from './pilot/server.mjs';
import {invitationCrypto} from './pilot/invitations.mjs';
import {createMatchStore} from './pilot/firestore.mjs';
import {reject} from './pilot/matches.mjs';
import { initializeApp, applicationDefault } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getMessaging } from 'firebase-admin/messaging';
import { createPushService } from './pilot/push.mjs';
import { getFirestore } from 'firebase-admin/firestore';
import { createApp } from './app.js';
import { createFirestoreStore } from './firestore-store.js';
import {createSocialProfileStore,createMatchNameResolver} from './social-profile.js';

const projectId=process.env.FIREBASE_PROJECT_ID||process.env.GOOGLE_CLOUD_PROJECT;
if (!projectId) throw new Error('FIREBASE_PROJECT_ID is required');
const app=initializeApp({credential:applicationDefault(),projectId});
const store=createFirestoreStore(getFirestore(app));
const allowedOrigins=(process.env.CORS_ORIGINS||'https://arcade.davidlwatsonjr.com').split(',');
const port=Number(process.env.PORT||8080);
const socialProfileStore=createSocialProfileStore(getFirestore(app));
const pilot = process.env.PILOT_ENABLED === "true" ? matchHandler(createMatchStore(getFirestore(app)),allowedOrigins[0],async token=>{
  try{return (await getAuth(app).verifyIdToken(token)).uid;}catch{reject(401,'Invalid player identity.');}
}, createPushService(getFirestore(app), getMessaging(app), allowedOrigins[0]), invitationCrypto(process.env.ARCADE_INVITE_KEY),createMatchNameResolver(socialProfileStore,getAuth(app))) : undefined;
const server=createApp({store,pilot,socialProfileStore,buildSha:process.env.ARCADE_BUILD_SHA,verifyProfileToken:token=>getAuth(app).verifyIdToken(token,true),verifyToken: token=>getAuth(app).verifyIdToken(token),allowedOrigins});
server.listen(port,'0.0.0.0',()=>console.log('arcade-api listening',port));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>process.exit(0)));
