import {randomBytes} from 'node:crypto';
import {HttpError} from '../contracts.js';
import {normalizeDisplayName} from '../social-profile.js';
import {games} from '../pilot/games.mjs';
import {change,digest,newMatch} from '../pilot/matches.mjs';
import {friendFor} from './relationship.js';
import {validHandle} from './participants.js';
import {friendTombstoneRef,assertSocialActive} from './deactivation.js';

const day=86400000;
export const invitationLifetime=2*day;
const closedLifetime=7*day,pendingLimit=10,dailyLimit=30;
const data=s=>s.exists?s.data():null;
const seat=uid=>'account-'+uid;
const unavailable=()=>new HttpError(404,'invitation_unavailable','This invitation is no longer available.');
const isOpen=(invitation,now)=>invitation?.status==='pending'&&now<invitation.expiresAt;
// One Match per invitation, however many times it is accepted.
const matchIdFor=id=>digest('direct-invitation:'+id).slice(0,32)
  .replace(/(.{8})(.{4})(.{4})(.{4})(.{12})/,'$1-$2-$3-$4-$5');

// The Match rules own which Games can be invited; there is no second list here.
function requireSupported(game){
  try{newMatch(game,'account-check','Player','');}
  catch{throw new HttpError(400,'bad_request','Choose a supported game.');}
}

// Direct match invitations between current Friends. Actor UIDs come from a
// verified token. An invitation belongs to one Friendship (its contact ID), so
// ending that Friendship voids it and a later Friendship cannot revive it.
export function createDirectInvitations(db,{clock=Date.now}={}){
  const invitations=db.collection('arcadeDirectInvitations'),pairs=db.collection('arcadeFriendPairs');
  const profiles=db.collection('arcadeSocialProfiles'),matches=db.collection('arcadePilotMatches');
  const memberOf=actor=>invitations.where('members','array-contains',actor);
  const other=(invitation,actor)=>invitation.from===actor?invitation.to:invitation.from;
  const stillFriends=(pair,invitation)=>Boolean(pair)&&pair.contactId===invitation.contact&&friendFor(pair,invitation.from)===invitation.to;

  async function send(actor,{id,friend,game}){
    if(!validHandle(id)||!validHandle(friend))throw new HttpError(400,'bad_request','Invalid invitation.');
    requireSupported(game);
    const found=await pairs.where('contactId','==',friend).limit(2).get();
    const pairDoc=found.docs.find(doc=>friendFor(doc.data(),actor));
    if(!pairDoc)throw new HttpError(404,'friend_unavailable','This friend is no longer available.');
    const ref=invitations.doc(id);
    return db.runTransaction(async tx=>{
      const [existing,pairSnapshot,mine]=await Promise.all([tx.get(ref),tx.get(pairDoc.ref),tx.get(memberOf(actor))]);
      const pair=data(pairSnapshot),to=pair&&friendFor(pair,actor),now=clock();
      assertSocialActive(await tx.get(friendTombstoneRef(db,actor)));
      if(existing.exists){
        if(data(existing).from!==actor)throw unavailable();
        return {created:false};
      }
      if(!to||pair.contactId!==friend||(await tx.get(friendTombstoneRef(db,to))).exists)
        throw new HttpError(404,'friend_unavailable','This friend is no longer available.');
      const known=mine.docs.map(doc=>doc.data()),open=known.filter(item=>isOpen(item,now));
      const same=open.find(item=>item.contact===friend&&item.game===game);
      if(same)throw new HttpError(409,'already_invited',same.from===actor?'You already invited them to this game.':'They already invited you to this game. Accept their invitation in Friends.');
      const sent=known.filter(item=>item.from===actor),pending=sent.filter(item=>isOpen(item,now));
      // Ending a Friendship voids its invitations, so they no longer count.
      const pairOf=pending.length>=pendingLimit?await Promise.all(pending.map(item=>tx.get(pairs.doc(item.pair)))):[];
      if(pairOf.filter((doc,index)=>stillFriends(data(doc),pending[index])).length>=pendingLimit||sent.filter(item=>item.createdAt>now-day).length>=dailyLimit)
        throw new HttpError(429,'invitation_limit','Too many invitations. Try again later.');
      tx.create(ref,{id,members:[actor,to].sort(),from:actor,to,contact:friend,pair:pairDoc.id,game,status:'pending',createdAt:now,expiresAt:now+invitationLifetime,closedAt:null});
      return {created:true,recipient:to};
    });
  }

  // Pending invitations only. Declines, blocks and removals all look the same.
  async function list(actor){
    const now=clock();
    return db.runTransaction(async tx=>{
      const [snapshot,removed]=await Promise.all([tx.get(memberOf(actor)),tx.get(friendTombstoneRef(db,actor))]);
      assertSocialActive(removed);
      const records=snapshot.docs.map(doc=>doc.data());
      const items=await Promise.all(records.filter(item=>isOpen(item,now)).map(async item=>{
        const uid=other(item,actor);
        const [pair,profile,gone]=await Promise.all([tx.get(pairs.doc(item.pair)),tx.get(profiles.doc(uid)),tx.get(friendTombstoneRef(db,uid))]);
        return !stillFriends(data(pair),item)||gone.exists?null:{
          id:item.id,game:item.game,direction:item.to===actor?'received':'sent',friend:item.contact,
          displayName:normalizeDisplayName(data(profile)?.displayName)??'Player',createdAt:item.createdAt,expiresAt:item.expiresAt,
        };
      }));
      return items.filter(Boolean).sort((a,b)=>b.createdAt-a.createdAt||a.id.localeCompare(b.id));
    },{readOnly:true});
  }

  async function accept(actor,id,resolveName){
    if(!validHandle(id))throw unavailable();
    const ref=invitations.doc(id),prior=data(await ref.get());
    if(prior?.to!==actor)throw unavailable();
    const accepted=item=>({matchId:matchIdFor(id),game:item.game});
    if(prior.status==='accepted')return accepted(prior);
    // An API rolled back to before this game leaves the invitation pending.
    if(!games.has(prior.game))throw new HttpError(409,'game_unavailable','This game is unavailable right now. Try again later.');
    const names=await Promise.all([prior.from,prior.to].map(resolveName));
    return db.runTransaction(async tx=>{
      const [snapshot,pair,...tombstones]=await Promise.all([tx.get(ref),tx.get(pairs.doc(prior.pair)),
        ...[actor,prior.from].map(uid=>tx.get(friendTombstoneRef(db,uid)))]);
      const current=data(snapshot);
      assertSocialActive(tombstones[0]);
      if(current?.status==='accepted')return accepted(current);
      if(!isOpen(current,clock())||tombstones[1].exists||!stillFriends(data(pair),current))throw unavailable();
      // Reuse creation and join, so this is an ordinary Match in every respect.
      // The one-time credential is discarded; nobody can join by link.
      const credential=randomBytes(24).toString('hex');
      const match=newMatch(current.game,seat(current.from),names[0],credential);
      match.id=matchIdFor(id);
      change(match,seat(actor),{type:'join',name:names[1],invite:credential});
      tx.create(matches.doc(match.id),match);
      tx.update(ref,{status:'accepted',closedAt:clock()});
      return {...accepted(current),match};
    });
  }

  async function close(actor,id,type){
    if(!validHandle(id))throw unavailable();
    const ref=invitations.doc(id);
    await db.runTransaction(async tx=>{
      const [snapshot,removed]=await Promise.all([tx.get(ref),tx.get(friendTombstoneRef(db,actor))]);
      assertSocialActive(removed);
      const current=data(snapshot);
      if(!current||current[type==='decline'?'to':'from']!==actor)throw unavailable();
      const status=type==='decline'?'declined':'cancelled';
      if(current.status===status)return;
      if(current.status!=='pending')throw unavailable();
      tx.update(ref,{status,closedAt:clock()});
    });
  }

  const expired=(item,now)=>(item.closedAt??item.expiresAt)+closedLifetime<=now;
  async function cleanup(actor){
    const now=clock(),snapshot=await memberOf(actor).get();
    const due=snapshot.docs.filter(doc=>expired(doc.data(),now)).slice(0,20);
    // Closed and expired invitations never reopen, so no recheck is needed.
    await Promise.all(due.map(doc=>doc.ref.delete()));
    return due.length;
  }
  return {send,list,accept,close,cleanup};
}
