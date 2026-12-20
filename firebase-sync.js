const DELETED_REVISION = "00000000-0000-0000-0000-000000000000";
export function makeCloudSync(sdk, db, uid, isCurrent) {
 const {collection,doc,getDoc,getDocs,runTransaction,serverTimestamp} = sdk;
 const path=kind=>collection(db,'cocOwners',uid,kind);
 const ref=(kind,id)=>doc(path(kind),id);
 const ensure=()=>{if(!isCurrent()) throw Error('session');};
 const revision=()=>crypto.randomUUID();
 return {
  async list(){ensure();const snap=await getDocs(path('projects'));ensure();
   return snap.docs.map(d=>({id:d.id,...d.data(),updatedAt:d.data().updatedAt?.toMillis?.()||0}));},
  async head(id){ensure();const snapshot=await getDoc(ref('projects',id));ensure();return snapshot.exists()?snapshot.data().revision:null;},
  async read(id){return runTransaction(db,async t=>{
   ensure();const a=await t.get(ref('projects',id));ensure();
   if(a.exists()&&a.data().revision===DELETED_REVISION)return {revision:DELETED_REVISION};
   const b=await t.get(ref('contents',id));ensure();
   if(!a.exists()&&!b.exists()) return null;
   if(!a.exists()||!b.exists()||a.data().revision!==b.data().revision) throw Error('corrupt');
   return {...a.data(),payload:b.data().payload,updatedAt:a.data().updatedAt?.toMillis?.()||0};
  });},
  async write(id,expected,name,payload){
   if(new TextEncoder().encode(payload).length>850000) throw Error('size');
   const next=revision();
   await runTransaction(db,async t=>{
    ensure(); const a=ref('projects',id),b=ref('contents',id),old=await t.get(a);ensure();
    if(old.data()?.revision===DELETED_REVISION||(old.exists()?old.data().revision:null)!==expected) throw Error('conflict');
    t.set(a,{name,revision:next,updatedAt:serverTimestamp()});
    t.set(b,{payload,revision:next});
   });
   return next;
  },
  async deleteEverywhereMany(entries){await runTransaction(db,async t=>{
   ensure();
   const refs=entries.map(([id,expected])=>({id,expected,a:ref('projects',id)}));
   const snapshots=await Promise.all(refs.map(({a})=>t.get(a)));ensure();
   // Validate the entire selection before any write.
   for(let i=0;i<refs.length;i++){
    const actual=snapshots[i].data()?.revision??null;
    if(actual!==DELETED_REVISION&&actual!==refs[i].expected)throw Error('conflict');
   }
   for(let i=0;i<refs.length;i++){
    if(snapshots[i].data()?.revision===DELETED_REVISION)continue;
    const {id,a}=refs[i];
    t.set(a,{name:'削除済み',revision:DELETED_REVISION,updatedAt:serverTimestamp()});
    t.delete(ref('contents',id));
   }
  });},
  async remove(id,expected){await runTransaction(db,async t=>{
   ensure(); const a=ref('projects',id),old=await t.get(a);ensure();
   if(!old.exists())return;
   if(old.data().revision===DELETED_REVISION||old.data().revision!==expected)throw Error('conflict');
   t.delete(a);t.delete(ref('contents',id));
  });}
 };
}
