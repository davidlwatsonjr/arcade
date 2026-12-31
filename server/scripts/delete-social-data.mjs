// Operator-run deletion of one account's Friends data. See server/README.md.
// Usage: node server/scripts/delete-social-data.mjs <uid> --confirm
import {initializeApp,applicationDefault} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {createFriendDeactivation} from '../src/friends/deactivation.js';

export async function deleteSocialData(db,uid){
  const deactivation=createFriendDeactivation(db);
  // The tombstone fences new writes before anything is removed.
  await deactivation.begin(uid);
  const removed={invitations:0,pairs:0,receipts:0};
  for(;;){
    const batch=await deactivation.cleanup(uid);
    for(const kind of Object.keys(removed))removed[kind]+=batch[kind].removed;
    if(Object.keys(removed).every(kind=>batch[kind].examined===0))return removed;
  }
}

if(process.argv[1]&&import.meta.url===new URL('file://'+process.argv[1]).href){
  const [uid,confirm]=process.argv.slice(2);
  if(!uid||confirm!=='--confirm'){
    console.error('Usage: node server/scripts/delete-social-data.mjs <uid> --confirm');
    process.exit(1);
  }
  if(!process.env.FIREBASE_PROJECT_ID)throw new Error('FIREBASE_PROJECT_ID is required');
  const app=initializeApp({credential:applicationDefault(),projectId:process.env.FIREBASE_PROJECT_ID});
  console.log(await deleteSocialData(getFirestore(app),uid));
}
