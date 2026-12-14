// Run after node v4/cloud-trial.mjs. Optionally pass a local snapshot {meta,rows}.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script} from 'node:vm'
const source=readFileSync(process.argv[3]||'mahjong-v4-T5.html','utf8')
const script=source.split('<script>(function(){')[1].split('})();</script>')[0]
new Script('(function(){'+script+'})()')
const {restoreAccount,syncStep,canonical,validate,reconstruct,syncFingerprint}=new Function(script.slice(0,script.indexOf('const game='))+'return {restoreAccount,syncStep,canonical:stableJson,validate:checkedBackup,reconstruct:reconstructBackup,syncFingerprint}')()
const names=['a','b','c','d']
const snapshot=process.argv[2]?JSON.parse(readFileSync(process.argv[2])):{meta:{players:names,playerRegistry:names.map(name=>({name,id:name,deleted:false}))},rows:[{match_key:'suspended:x',version:7,payload:{kind:'suspended',match:{id:'x',status:'中断',names,playerIds:names,points:names.map(()=>25000),hands:[{},{}]}}}]}
const i=snapshot.rows.findIndex(r=>r.payload.kind==='suspended'&&r.payload.match.hands.length===2)
assert(i>=0)
const room='trial',uid='owner',key='mahjongV3Official'
async function test(mode){
 const rows=structuredClone(snapshot.rows)
 const match=rows[i].payload.match
 match.hands.pop()
 rows[i].version=3
 const map=new Map()
 const store={getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
 const client={auth:{getUser:async()=>({data:{user:{id:uid}}})},from(table){return {
  select(){return this},eq(k){return k==='owner_id'?{data:[{id:room,owner_id:uid}]}:this},
  maybeSingle(){return {data:table==='mahjong_v3_rooms'?{owner_id:uid}:{payload:snapshot.meta,version:1}}},
  order(){return this},range(){return {data:structuredClone(rows),count:rows.length}}
 }},rpc(){assert.fail('Unexpected cloud write')}}
 const opts={store,client,uid,official:{owner:uid,id:room},reconstruct,validate,canonical,current:()=>true,fingerprint:data=>syncFingerprint(validate(data),canonical)}
 await restoreAccount(opts)
 const load=()=>JSON.parse(store.getItem(key))
 const write=d=>[key,key+'_recovery'].forEach(k=>store.setItem(k,JSON.stringify(d)))
 const data=load()
 if(mode!=='plain'){
  data.active=data.suspendedMatches.splice(data.suspendedMatches.findIndex(m=>m.id===match.id),1)[0]
  data.active.status='進行中'
  if(mode==='edited')data.active.points[0]+=100
  if(mode==='draft')data.active.recordDraft={type:'ron'}
  write(data)
 }
 rows[i]=structuredClone(snapshot.rows[i])
 const result=await syncStep({...opts,canRefresh:()=>true,refresh:verifiedPull=>{
  if(mode==='race')write({...load(),players:[]})
  return restoreAccount({...opts,verifiedPull})
 }})
 if(mode==='edited'){
  assert.match(result,/競合/)
  assert.deepEqual(load(),data)
 }else{
  assert.match(result,/復元済み/)
  assert.equal(load().suspendedMatches.find(m=>m.id===match.id).hands.length,2)
 }
}
for(const mode of ['plain','opened','edited','draft'])await test(mode)
await assert.rejects(test('race'),/比較後/)
console.log('PASS: remote second hand, resume-only, real edit, draft, late change')
// Legacy drafts must not be carried into either cloud write or comparison data.
{
 const data=reconstruct(snapshot.meta,snapshot.rows)
 const suspended=data.suspendedMatches[0]
 suspended.recordDraft={riichi:['1'],scores:{1:{han:3,fu:40}}}
 assert(!JSON.stringify(validate(data)).includes('recordDraft'))
 assert(suspended.recordDraft)
 const game=JSON.parse(source.match(/^const game=(.*)$/m)[1])
 assert(!game.includes('window.location.reload()'))
 assert(!source.includes('parent.refreshView()'))
 assert(!game.slice(game.indexOf('function captureRecordDraft'),game.indexOf('function restoreRecordDraft')).includes('save()'))
 const draftApi=new Function('accountLocal',game.slice(game.indexOf('const draftStorageKey='),game.indexOf('function applyRemoteView'))+
 'function recordDraftKey(a){return a.id+"/"+a.hands.length}return {readDraft,writeDraft,clearDraft,recordDraftKey}')
 function endpoint(){
  const m=new Map()
  return draftApi({getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,v),removeItem:k=>m.delete(k)})
 }
 const a=endpoint(),b=endpoint()
 const draft={...suspended.recordDraft,key:a.recordDraftKey(suspended)}
 a.writeDraft(suspended,draft)
 assert.deepEqual(a.readDraft(suspended),draft)
 assert.equal(b.readDraft(suspended),null)
 assert.equal(a.readDraft({...suspended,hands:[...suspended.hands,{}]}),null)
 a.clearDraft(suspended)
 assert.equal(a.readDraft(suspended),null)
 console.log('PASS: isolated draft, controls, no reload, no legacy draft in shared payload')
}
