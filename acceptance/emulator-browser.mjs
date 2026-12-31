import {createRequire} from 'node:module';
import {spawn} from 'node:child_process';
import {randomBytes} from 'node:crypto';
import {createApp} from '../server/src/app.js';
import {createFirestoreStore} from '../server/src/firestore-store.js';
import {createSocialProfileStore,createMatchNameResolver} from '../server/src/social-profile.js';
import {createMatchStore} from '../server/src/pilot/firestore.mjs';
import {matchHandler} from '../server/src/pilot/server.mjs';
import {invitationCrypto} from '../server/src/pilot/invitations.mjs';
import {createPushService} from '../server/src/pilot/push.mjs';
import {createFriendsApi} from '../server/src/friends/http.js';
import {createFriendStore} from '../server/src/friends/store.js';
import {createFriendRetention} from '../server/src/friends/retention.js';
import {createDirectInvitations} from '../server/src/friends/invitations.js';
import {lookupCrypto} from '../server/src/friends/lookup-crypto.js';
const projectId='demo-arcade-acceptance';
if(process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099'||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8088')throw Error('Refusing non-local emulators');
if(process.env.GCLOUD_PROJECT&&process.env.GCLOUD_PROJECT!==projectId)throw Error('Unexpected emulator project');
if(process.env.VITE_ARCADE_API_URL!=='http://127.0.0.1:8080')throw Error('Use acceptance/env.sh for the built browser app');
const require=createRequire(new URL('../server/package.json',import.meta.url));
const {initializeApp,deleteApp}=require('firebase-admin/app');
const {getAuth}=require('firebase-admin/auth');
const {getFirestore}=require('firebase-admin/firestore');
const app=initializeApp({projectId}),db=getFirestore(app),verifyToken=token=>getAuth(app).verifyIdToken(token);
const origin='http://127.0.0.1:4173';
// Records deliveries for the browser tests instead of contacting Firebase.
let deliveries=0;
const messaging={send:async({token,data},dryRun)=>{
 if(dryRun)return;
 const order=String(++deliveries).padStart(6,'0');
 await db.doc('acceptancePushes/'+order).set({order,delivery:token+' '+new URL(data.url).hash.replace(/^#(match=)?/,'')});
}};
const push=createPushService(db,messaging,origin),secret=randomBytes(32).toString('hex'),resolveName=createMatchNameResolver(createSocialProfileStore(db),getAuth(app));
const handleMatch=matchHandler(createMatchStore(db),origin,async token=>(await verifyToken(token)).uid,push,invitationCrypto(secret),resolveName);
const friends=createFriendsApi({auth:getAuth(app),store:createFriendStore(db),invitations:createDirectInvitations(db),retention:createFriendRetention(db),crypto:lookupCrypto(secret),resolveName,push});
const active=new Set();
function pilot(req,res){
 const work=handleMatch(req,res);
 active.add(work);
 return work.finally(()=>active.delete(work));
}
const server=createApp({store:createFirestoreStore(db),socialProfileStore:createSocialProfileStore(db),verifyProfileToken:token=>getAuth(app).verifyIdToken(token,true),verifyToken,allowedOrigins:[origin],pilot,friends});
try{
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(8080,'127.0.0.1',resolve);});
 const child=spawn(process.execPath,['node_modules/@playwright/test/cli.js','test','emulator-',...process.argv.slice(2)],{stdio:'inherit',env:{...process.env,ARCADE_EMULATOR_BROWSER:'1',ARCADE_REPORT_DIR:'acceptance-report/emulator'}});
 const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('exit',code=>resolve(code??1));});
 process.exitCode=code;
}finally{
 server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 // A page can close while its last request is still in a transaction.
 await Promise.allSettled(active);await friends.idle();
 await db.terminate();await deleteApp(app);
}
