/** Firestore's Admin SDK bypasses security rules; ONLY use this after token verification. */
export function createFirestoreStore(db) {
  const ref = (uid,key)=>db.collection('arcadeUsers').doc(uid).collection('saves').doc(key);
  const normalize = doc=>({value:doc.value,revision:doc.revision,updatedAt:doc.updatedAt,bytes:doc.bytes});
  const conflict = current => Object.assign(new Error('Conflict'), {code:'revision_conflict',revision:current?.revision||0});
  return {
    async get(uid,key) { const snap=await ref(uid,key).get();return snap.exists?normalize(snap.data()):null; },
    async list(uid) {
      const snap=await db.collection('arcadeUsers').doc(uid).collection('saves').orderBy('__name__').limit(60).get();
      return snap.docs.map(doc=>({key:doc.id,revision:doc.data().revision,updatedAt:doc.data().updatedAt,bytes:doc.data().bytes}));
    },
    async put(uid,key,{value,baseRevision,bytes}) {
      const doc=ref(uid,key);
      return db.runTransaction(async tx=>{
        const snap=await tx.get(doc),current=snap.exists?snap.data():null;
        if ((current?.revision||0)!==baseRevision) throw conflict(current);
        const updatedAt=new Date().toISOString(),revision=baseRevision+1;
        tx.set(doc,{value,revision,bytes,updatedAt});
        return {value,revision,updatedAt,bytes};
      });
    },
    async delete(uid,key,baseRevision) {
      const doc=ref(uid,key);
      return db.runTransaction(async tx=>{
        const snap=await tx.get(doc),current=snap.exists?snap.data():null;
        if (!current || current.revision!==baseRevision) throw conflict(current);
        tx.delete(doc);
        return {deleted:true,revision:baseRevision};
      });
    }
  };
}
