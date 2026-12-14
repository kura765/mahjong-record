// node v4/migration-test.mjs [private backup filenames ...]
// Private data stays in memory. No network, file edits or names in reports.
import './build.mjs'
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {restoreAccount} from './restore.mjs'
import {syncFingerprint} from './sync.mjs'
import {migrateDevice} from './migration.mjs'
const shell=readFileSync('v4-local.html','utf8').split('<script type="module">')[1]
const {canonical,validate,normalize,reconstruct}=new Function(shell.slice(shell.indexOf('function reconstructBackup('),shell.indexOf('const allowedRoom='))+
 'return {canonical:stableJson,validate:checkedBackup,normalize:x=>normalizeLegacyBackup(x).data,reconstruct:reconstructBackup}')()
const official={owner:'owner',id:'room'},key='mahjongV3Official'
const names=['A','B','C','D']
const match={id:'m',names,playerIds:names,points:names.map(()=>25000),hands:[]}
const fixture={players:names,playerRegistry:names.map(id=>({id,name:id,deleted:false})),matches:[match],suspendedMatches:[],active:null}
function memory(entries=[]){
 const map=new Map(entries)
 return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
}
async function exercise(device,baseline,cloud=device){
 const {items,meta}=validate(normalize(baseline))
 const cp={roomId:'room',schema:1,meta,items:Object.fromEntries(items.map(i=>[i.key,{payload:i.payload,version:1}]))}
 const original=JSON.stringify(device)
 const legacy=memory([[key,original],[key+'_recovery',original],[key+'CloudCheckpoint:room',JSON.stringify(cp)]])
 const store=memory()
 const raw=validate(normalize(cloud))
 const rows=raw.items.map(i=>({match_key:i.key,payload:i.payload,version:1})).reverse()
 const client={auth:{getUser:async()=>({data:{user:{id:'owner'}}})},from(table){return {
  select(){return this},eq(){return table==='mahjong_v3_rooms'?{data:[{id:'room',owner_id:'owner'}]}:this},
  order(){return this},range(i,j){return {data:rows.slice(i,j+1),count:rows.length}},
  maybeSingle(){return {data:{payload:{...raw.meta,playerRegistry:cloud.playerRegistry},version:1}}}
 }}}
 const migrate=args=>migrateDevice({...args,legacy,validate,canonical})
 const opts={client,uid:'owner',store,official,current:()=>true,reconstruct,normalize,migrate,
  fingerprint:data=>syncFingerprint(validate(data),canonical)}
 const result=await restoreAccount(opts)
 const data=JSON.parse(store.getItem(key))
 assert.equal(legacy.getItem(key),original)
 assert.equal(store.getItem(key+'_recovery'),store.getItem(key))
 return {data,result,legacy,store,opts}
}
const changed={...fixture,active:{...match,id:'new'}}
const extra={...fixture,suspendedMatches:[{...match,id:'elsewhere'}]}
const merged=await exercise(changed,fixture,extra)
assert.deepEqual(merged.data,{...changed,suspendedMatches:extra.suspendedMatches})
assert.match(merged.result,/未送信/)
assert.match(await restoreAccount(merged.opts),/保留/)
assert.deepEqual(JSON.parse(merged.store.getItem(key)),merged.data)
const edit=title=>({...fixture,matches:[{...match,title}]})
await assert.rejects(exercise(edit('phone'),fixture,edit('pc')),/両方/)
await assert.rejects(exercise(fixture,fixture,{...fixture,matches:[]}),/欠け/)
await assert.rejects(exercise(changed,fixture,{...fixture,active:{...match,id:'other'}}),/複数/)
const arg={legacy:merged.legacy,room:'room',uid:'owner',official,remote:fixture,normalize,validate,canonical,reconstruct}
assert.equal(migrateDevice({...arg,uid:'stranger'}).data,fixture)
const plan=migrateDevice(arg)
merged.legacy.setItem(key,'late')
assert.throws(plan.verify,/移行中/)
assert.throws(()=>migrateDevice(arg),/予備/)
const absent={...fixture,players:[],playerRegistry:[]}
assert.equal(normalize(absent).playerRegistry.filter(p=>p.deleted).length,4)
assert.throws(()=>normalize({...absent,active:{...match,names:['Z','B','C','D']}}),/異なる/)
console.log('PASS: local and remote additions, pending edits, conflicting versions, missing matches, double active, ownership, stale data, legacy IDs')
const backups=process.argv.slice(2).map(p=>JSON.parse(readFileSync(p,'utf8')))
for(const source of backups){
 const {data,opts,store}=await exercise(source,source)
 assert.deepEqual(data,normalize(source))
 assert.deepEqual(data.matches,source.matches)
 const before=validate(data)
 await restoreAccount(opts)
 assert.deepEqual(JSON.parse(store.getItem(key)),data)
 const after=validate(JSON.parse(store.getItem(key)))
 assert.equal(await syncFingerprint(before,canonical),await syncFingerprint(after,canonical))
 console.log({records:before.items.length,hands:before.items.reduce((n,i)=>n+i.payload.match.hands.length,0),
  suspended:data.suspendedMatches.length,deletedPlayersRestored:data.playerRegistry.length-source.playerRegistry.length})
}
// Optional comparison: supply older and newer exports in that order.
if(backups.length===2){
 const [older,newer]=backups
 const expected=await syncFingerprint(validate(normalize(newer)),canonical)
 for(const [local,cloud] of [[older,newer],[newer,older]]){
  const {data,result}=await exercise(local,older,cloud)
  assert.equal(await syncFingerprint(validate(data),canonical),expected)
  console.log('PASS:',result)
 }
}
