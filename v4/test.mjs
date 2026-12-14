import './build.mjs'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {Script,runInNewContext} from 'node:vm'
import {accountStorage} from './storage.mjs'
const shell=readFileSync('v4-local.html','utf8').split('<script type="module">')[1].split('</script>')[0]
new Function('return (async()=>{'+shell+'})()')
const game=JSON.parse(shell.match(/^const game=(.*)$/m)[1])
for(const [,code] of game.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g))new Script(code)
assert(!/\b(localStorage|sessionStorage)\b/.test(game))
const map=new Map([['mahjongV3Official','legacy']])
const raw={get length(){return map.size},key:i=>[...map.keys()][i],getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),removeItem:k=>map.delete(k)}
const id=n=>'00000000-0000-0000-0000-00000000000'+n
assert.throws(()=>accountStorage(raw,''))
const a=accountStorage(raw,id(1)),b=accountStorage(raw,id(2))
const KEY='mahjongV3Official',RECOVERY_KEY=KEY+'_recovery'
function save(accountLocal,name){
 const db={players:[name],matches:[{name}],active:{name}}
 return runInNewContext(game.slice(game.indexOf('function save(){'),game.indexOf('function showStorageNotice'))+';save()',{
  accountLocal,KEY,RECOVERY_KEY,db,OFFICIAL_STAGE_LOCAL_INPUT_LOCKED:false,storageReadError:null,
  document:{getElementById:()=>null},window:{dispatchEvent(){}},Event,diagProbe:()=>({state:"ok"}),diagRecord(){},alert:console.log
 })
}
assert(save(a,'A'))
assert.equal(b.getItem(KEY),null)
assert(save(b,'B'))
assert.equal(JSON.parse(b.getItem(RECOVERY_KEY)).active.name,'B')
assert.equal(a.length,2)
assert.equal(a.key(0),KEY)
a.close()
assert.throws(()=>a.setItem(KEY,'late'))
const again=accountStorage(raw,id(1))
assert.equal(JSON.parse(again.getItem(KEY)).matches[0].name,'A')
again.removeItem(KEY)
assert.equal(JSON.parse(b.getItem(KEY)).players[0],'B')
assert.equal(map.get(KEY),'legacy')
console.log('PASS: shell, game, owner isolation, backup, switch, stale writes, legacy preservation')

import {restoreAccount} from './restore.mjs'
const reconstruct=runInNewContext('('+shell.slice(shell.indexOf('function reconstructBackup('),shell.indexOf('// Read-only cloud adapter')).trim()+')')
const official={owner:'me',id:'home'}
function fixture(){
 const memory=new Map()
 const state={live:true,owner:'me',rows:['completed','suspended','active'].map((kind,i)=>({
  match_key:kind+':'+(i+1),version:1,payload:{kind,match:{id:i+1,names:['A','B','C','D']}}
 })),rooms:[{owner_id:'friend',id:'other'},{owner_id:'me',id:'home'}]}
 const store={getItem:k=>memory.get(k)??null,setItem(k,v){if(state.full&&k===KEY)throw Error();memory.set(k,v)},removeItem:k=>memory.delete(k)}
 let reads=0
 const client={auth:{getUser:async()=>({data:{user:{id:state.owner}}})},from(table){
  return {select(){return this},eq(k,v){
   if(table==='mahjong_v3_rooms')return {data:state.rooms}
   assert.equal(v,'home')
   return this
  },maybeSingle(){return {data:{payload:{players:['A'],playerRegistry:[]},version:1}}},
  order(){return this},range(offset){
   if(!offset)reads++
   if(state.fail)return {error:true}
   if(state.switch)state.live=false
   if(state.concurrent)store.setItem(KEY,'edit')
   const data=structuredClone(state.rows.slice(offset,offset+1))
   if(state.race&&reads>1)data[0].version++
   return {data,count:state.rows.length}
  }}
 }}
 const run=()=>restoreAccount({client,store,official,uid:'me',current:()=>state.live,reconstruct,pick:()=>assert.fail()})
 return {state,store,run,memory}
}
const one=fixture(),two=fixture()
await one.run()
await two.run()
assert.equal(one.store.getItem(KEY),two.store.getItem(KEY))
const restored=JSON.parse(one.store.getItem(KEY))
assert.equal(restored.active.id,3)
assert.equal(restored.suspendedMatches.length,1)
assert.equal(restored.matches.length,1)
one.state.rows[0].payload.match.title='new'
await one.run()
assert.equal(JSON.parse(one.store.getItem(KEY)).matches[0].title,'new')
one.state.rows.shift()
assert.match(await one.run(),/削除/)
one.store.setItem(KEY,'unsent')
assert.match(await one.run(),/保持/)
assert.equal(one.store.getItem(KEY),'unsent')
for(const change of [{owner:'foreign'},{rooms:[]},{race:true},{full:true},{switch:true},{fail:true},{concurrent:true}]){
 const f=fixture()
 Object.assign(f.state,change)
 await assert.rejects(f.run)
 assert.equal(f.store.getItem(KEY),change.concurrent?'edit':null)
 assert.equal(f.store.getItem(RECOVERY_KEY),null)
}
console.log('PASS: two devices, paginated restore, change detection, local edits, auth, race, quota and network errors')

import {syncStep,syncFingerprint,syncDigest} from './sync.mjs'
const {validate,canonical,appendOnly}=new Function(shell.slice(shell.indexOf('function stableJson('),shell.indexOf('async function syncDigest('))+
 'return {validate:checkedBackup,canonical:stableJson,appendOnly:onlyNewPlayersAdded}')()
const players=['A','B','C','D']
const sample={players,playerRegistry:players.map(id=>({id,name:id,deleted:false})),matches:[],active:null,suspendedMatches:[]}
const hand={id:'1',names:players,playerIds:players,points:players.map(()=>25000),hands:[]}
async function simulation(){
 const store=accountStorage(raw,id(5))
 const save=db=>[KEY,RECOVERY_KEY].forEach(k=>store.setItem(k,JSON.stringify(db)))
 save(sample)
 const cloud={meta:validate(sample).meta,rows:[],calls:[],owner:'me',uid:'me'}
 store.setItem('restore-v1',JSON.stringify({room:'test',hash:await syncDigest(JSON.stringify(sample)),cloud:await syncFingerprint(validate(sample),canonical)}))
 const client={auth:{getUser:async()=>({data:{user:{id:cloud.uid}}})},from(table){
  return {select(){return this},eq(k,v){assert.equal(v,'test');return this},order(){return this},
   maybeSingle(){return {data:table==='mahjong_v3_rooms'?{owner_id:cloud.owner}:{payload:cloud.meta,version:1}}},
   range(){if(cloud.offline)throw Error('offline');return {data:structuredClone(cloud.rows),count:cloud.rows.length}}}
 },async rpc(name,p){
  assert.equal(p.p_room_id,'test')
  cloud.calls.push(name)
  if(name==='mahjong_v3_append_players')cloud.meta=p.p_new_meta
  else{
   const row=cloud.rows.find(r=>r.match_key===(p.p_old_key||p.p_match_key))
   assert.equal(p.p_expected_version,row?.version??null)
   if(cloud.reject)return {error:Error('version')}
   const next={payload:p.p_payload,version:(row?.version||0)+1,match_key:p.p_new_key||p.p_match_key}
   if(row)Object.assign(row,next)
   else cloud.rows.push(next)
  }
  if(cloud.lost)throw Error('lost')
  return {}
 }}
 const step=(overrides={})=>syncStep({client,uid:'me',store,current:()=>true,allowedRoom:'test',official:{id:'prod',owner:'someone'},validate,canonical,appendOnly,reconstruct,canRefresh:()=>false,refresh:()=> 'pulled',...overrides})
 return {cloud,step,save,store}
}
{
 const {cloud,step,save,store}=await simulation()
 save({...sample,active:hand})
 cloud.offline=true
 await assert.rejects(step(),/offline/)
 cloud.offline=false
 assert.match(await step({allowedRoom:''}),/送信停止/)
 assert.match(await step({official:{id:'test',owner:'me'}}),/送信停止/)
 cloud.uid='changed'
 assert.match(await step(),/ログイン/)
 assert.equal(cloud.calls.length,0)
 cloud.uid='me'
 cloud.lost=true
 await assert.rejects(step(),/lost/)
 cloud.lost=false
 assert.equal(await step(),'同期済み')
 assert.equal(cloud.calls.length,1)
 save({...sample,active:{...hand,title:'update'}})
 cloud.reject=true
 await assert.rejects(step(),/version/)
 cloud.reject=false
 await step()
 save({...sample,matches:[hand]})
 await step()
 assert.equal(cloud.calls.at(-1),'mahjong_v3_transition_match')
 assert.equal(await step(),'同期済み')
 cloud.rows[0].payload.match.title='PC'
 cloud.rows[0].version++
 assert.match(await step(),/入力終了/)
 assert.equal(await step({canRefresh:()=>true}),'pulled')
 save({...sample,matches:[{...hand,title:'phone'}]})
 assert.match(await step(),/競合/)
 assert.equal(JSON.parse(store.getItem(KEY)).matches[0].title,'phone')
}
{
 const {cloud,step,save}=await simulation()
 save({...sample,players:[...players,'E'],playerRegistry:[...sample.playerRegistry,{id:'E',name:'E',deleted:false}],active:hand})
 await step()
 await step()
 assert.deepEqual(cloud.calls,['mahjong_v3_append_players','mahjong_v3_save_match'])
 assert.equal(await step(),'同期済み')
}
console.log('PASS: offline retry, lost response, production block, stale auth, conditional update, transition, conflict, pull deferral, append players')
{
 const isolated=accountStorage(accountStorage(raw,id(9)),id(1))
 isolated.setItem(KEY,'trial')
 assert.equal(map.get(isolated.prefix+KEY),'trial')
 assert.notEqual(again.getItem(KEY),'trial')
 const {cloud,step,save}=await simulation()
 save({...sample,active:hand})
 cloud.lost=true
 await assert.rejects(step(),/lost/)
 save({...sample,active:{...hand,title:'next edit'}})
 cloud.lost=false
 await step()
 assert.equal(await step(),'同期済み')
 assert.equal(cloud.rows.length,1)
 assert.equal(cloud.rows[0].payload.match.title,'next edit')
}
console.log('PASS: isolated trial storage and subsequent edit after interrupted acknowledgement')
