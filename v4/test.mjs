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
